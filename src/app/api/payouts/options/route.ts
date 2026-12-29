import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import db from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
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
    return NextResponse.json({ error: "M-Pesa payouts are available to eligible earners in Kenya." }, { status: 403 });
  }
  return NextResponse.json({
    currency: "KES",
    method: "mobile_money",
    options: [{ name: "M-Pesa", code: "mpesa" }],
  });
}
