import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { encryptPayoutDetails } from "@/lib/intasend";
import db from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to view payout setup." }, { status: 401 });
  const creatorEnabled = Boolean(
    await db.queryOne(
      `SELECT 1 FROM creator_profiles WHERE user_id = ? AND creator_enabled = 1
       UNION SELECT 1 FROM creator_earnings WHERE creator_id = ? AND status = 'pending'`,
      [user.id, user.id],
    ),
  );
  if ((user.role !== "companion" && !creatorEnabled) || user.country !== "KE") {
    return NextResponse.json({ error: "Payout setup is for eligible earners in Kenya." }, { status: 403 });
  }
  const recipient = await db.queryOne(
    'SELECT method, currency, updated_at AS "updatedAt" FROM payout_recipients WHERE user_id = ?',
    [user.id],
  );
  return NextResponse.json({ recipient: recipient ?? null });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to set up payouts." }, { status: 401 });
  const creatorEnabled = Boolean(
    await db.queryOne(
      `SELECT 1 FROM creator_profiles WHERE user_id = ? AND creator_enabled = 1
       UNION SELECT 1 FROM creator_earnings WHERE creator_id = ? AND status = 'pending'`,
      [user.id, user.id],
    ),
  );
  if ((user.role !== "companion" && !creatorEnabled) || user.country !== "KE") {
    return NextResponse.json({ error: "Payout setup is for eligible earners in Kenya." }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid payout setup request." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid payout setup request." }, { status: 400 });
  }
  const legalName = typeof body.legalName === "string" ? body.legalName.trim() : "";
  const accountNumber = typeof body.accountNumber === "string" ? body.accountNumber.trim() : "";
  const enteredPhone = accountNumber.replace(/[\s()-]/g, "");
  if (legalName.length < 2 || legalName.length > 100) {
    return NextResponse.json({ error: "Enter the M-Pesa account holder’s name." }, { status: 400 });
  }
  if (!/^(?:\+?254|0)?[17][0-9]{8}$/.test(enteredPhone)) {
    return NextResponse.json({ error: "Enter a valid Kenyan M-Pesa phone number." }, { status: 400 });
  }
  const phone = enteredPhone.replace(/^\+/, "").replace(/^0/, "254");
  let accountCiphertext: string;
  try {
    accountCiphertext = encryptPayoutDetails({ name: legalName, phone });
  } catch (error) {
    console.error("Payout encryption is not configured.", error);
    return NextResponse.json({ error: "Secure payout setup is incomplete. Please contact support." }, { status: 503 });
  }

  await db.execute(
    `INSERT INTO payout_recipients
     (user_id, recipient_code, method, currency, account_ciphertext, updated_at)
     VALUES (?, 'intasend-mpesa', 'mobile_money', 'KES', ?, CURRENT_TIMESTAMP)
     ON CONFLICT(user_id) DO UPDATE SET
       recipient_code = excluded.recipient_code,
       method = excluded.method,
       currency = excluded.currency,
       account_ciphertext = excluded.account_ciphertext,
       updated_at = CURRENT_TIMESTAMP`,
    [user.id, accountCiphertext],
  );
  return NextResponse.json({
    recipient: { method: "mobile_money", currency: "KES" },
    message: "Your M-Pesa payout details are encrypted and saved.",
  });
}
