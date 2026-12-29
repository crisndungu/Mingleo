import { timingSafeEqual, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import db from "@/lib/db";
import { decryptPayoutDetails, intasendRequest } from "@/lib/intasend";
import { payoutMinimumKes } from "@/lib/payments";

export const runtime = "nodejs";

type IntaSendPayout = {
  tracking_id?: string;
  transaction_id?: string;
  id?: string;
  status?: string;
};
type Earning = { id: number; amount: number; currency: string };
type CreatorEarning = { id: number; amount: number };
type Recipient = { user_id: number; account_ciphertext: string };

function validCronSecret(request: Request) {
  const secret = process.env.PAYOUT_CRON_SECRET;
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || !supplied) return false;
  const expectedBuffer = Buffer.from(secret);
  const suppliedBuffer = Buffer.from(supplied);
  return (
    expectedBuffer.length === suppliedBuffer.length &&
    timingSafeEqual(expectedBuffer, suppliedBuffer)
  );
}

export async function POST(request: Request) {
  if (!validCronSecret(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (!process.env.INTASEND_SECRET_KEY || !process.env.INTASEND_PUBLISHABLE_KEY) {
    return NextResponse.json({ error: "IntaSend payouts are not configured." }, { status: 503 });
  }

  let rates: Record<string, unknown>;
  try {
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return NextResponse.json({ error: "Provide an admin-entered USD-to-KES exchange rate." }, { status: 400 });
    }
    const value = (body as { rates?: unknown }).rates;
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      return NextResponse.json({ error: "Provide an admin-entered USD-to-KES exchange rate." }, { status: 400 });
    }
    rates = value as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid payout batch request." }, { status: 400 });
  }
  const rate = rates.KES;
  if (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0 || rate > 100_000) {
    return NextResponse.json({ error: "Provide a valid USD-to-KES rate." }, { status: 400 });
  }

  const recipients = await db.queryAll<Recipient>(
    `SELECT DISTINCT r.user_id, r.account_ciphertext
     FROM payout_recipients r
     JOIN users u ON u.id = r.user_id
     WHERE u.country = 'KE'
       AND (
         u.role = 'companion'
         OR EXISTS (
           SELECT 1 FROM creator_profiles cp
           WHERE cp.user_id = r.user_id AND cp.creator_enabled = 1
         )
         OR EXISTS (
           SELECT 1 FROM creator_earnings ce
           WHERE ce.creator_id = r.user_id AND ce.status = 'pending'
         )
       )
       AND r.currency = 'KES' AND r.method = 'mobile_money'
       AND r.account_ciphertext IS NOT NULL
       AND (
         EXISTS (
           SELECT 1 FROM earnings e
           WHERE e.companion_id = r.user_id AND e.status = 'pending'
             AND NOT EXISTS (
               SELECT 1 FROM payout_items i
               JOIN payout_batches b ON b.id = i.payout_batch_id
               WHERE i.earning_id = e.id AND b.status IN ('processing', 'pending', 'success')
             )
         )
         OR EXISTS (
           SELECT 1 FROM creator_earnings e
           WHERE e.creator_id = r.user_id AND e.status = 'pending'
             AND NOT EXISTS (
               SELECT 1 FROM creator_payout_items i
               JOIN payout_batches b ON b.id = i.payout_batch_id
               WHERE i.creator_earning_id = e.id AND b.status IN ('processing', 'pending', 'success')
             )
         )
       )`,
  );

  const batches: { userId: number; reference: string; status: string }[] = [];
  for (const recipient of recipients) {
    const reference = `mingleo_${randomUUID().replaceAll("-", "")}`;
    const reserved = await db.transaction(async (tx) => {
      const earnings = await tx.queryAll<Earning>(
        `SELECT e.id, e.amount, e.currency
         FROM earnings e
         WHERE e.companion_id = ? AND e.currency IN ('USD', 'KES') AND e.status = 'pending'
           AND NOT EXISTS (
             SELECT 1 FROM payout_items i
             JOIN payout_batches b ON b.id = i.payout_batch_id
             WHERE i.earning_id = e.id AND b.status IN ('processing', 'pending', 'success')
           )`,
        [recipient.user_id],
      );
      const creatorEarnings = await tx.queryAll<CreatorEarning>(
        `SELECT e.id, e.amount
         FROM creator_earnings e
         WHERE e.creator_id = ? AND e.currency = 'KES' AND e.status = 'pending'
           AND NOT EXISTS (
             SELECT 1 FROM creator_payout_items i
             JOIN payout_batches b ON b.id = i.payout_batch_id
             WHERE i.creator_earning_id = e.id AND b.status IN ('processing', 'pending', 'success')
           )`,
        [recipient.user_id],
      );
      if (!earnings.length && !creatorEarnings.length) return null;
      const usdCents = earnings
        .filter((earning) => earning.currency === "USD")
        .reduce((sum, earning) => sum + earning.amount, 0);
      const localKes = earnings
        .filter((earning) => earning.currency === "KES")
        .reduce((sum, earning) => sum + earning.amount, 0);
      const contentKes = creatorEarnings.reduce((sum, earning) => sum + earning.amount, 0);
      const amountKes = Math.round((usdCents / 100) * rate) + localKes + contentKes;
      if (amountKes < payoutMinimumKes) return null;
      if (!Number.isSafeInteger(amountKes)) {
        throw new Error(`Calculated payout amount is invalid for companion ${recipient.user_id}.`);
      }
      const inserted = await tx.execute(
        `INSERT INTO payout_batches
         (user_id, reference, recipient_code, amount, currency, usd_cents, fx_rate, status)
         VALUES (?, ?, 'intasend-mpesa', ?, 'KES', ?, ?, 'processing') RETURNING id`,
        [recipient.user_id, reference, amountKes, usdCents, rate],
      );
      for (const earning of earnings) {
        await tx.execute("INSERT INTO payout_items (payout_batch_id, earning_id) VALUES (?, ?)", [
          inserted.lastInsertRowid,
          earning.id,
        ]);
      }
      for (const earning of creatorEarnings) {
        await tx.execute(
          "INSERT INTO creator_payout_items (payout_batch_id, creator_earning_id) VALUES (?, ?)",
          [inserted.lastInsertRowid, earning.id],
        );
      }
      return { amountKes };
    });
    if (!reserved) continue;

    try {
      const details = decryptPayoutDetails(recipient.account_ciphertext);
      const payout = await intasendRequest<IntaSendPayout>("/api/v1/send-money/initiate/", {
        provider: "MPESA-B2C",
        currency: "KES",
        requires_approval: "NO",
        transactions: [{
          name: details.name,
          account: details.phone,
          amount: String(reserved.amountKes),
          api_ref: reference,
        }],
      }, { secret: true });
      if (payout.status?.toUpperCase() === "FAILED" || payout.status?.toUpperCase() === "ERROR") {
        await db.execute(
          "UPDATE payout_batches SET status = 'failed', updated_at = CURRENT_TIMESTAMP WHERE reference = ?",
          [reference],
        );
        batches.push({ userId: recipient.user_id, reference, status: "failed" });
        continue;
      }
      const transferCode = payout.tracking_id ?? payout.transaction_id ?? payout.id ?? reference;
      await db.execute(
        `UPDATE payout_batches
         SET status = 'pending', transfer_code = ?, updated_at = CURRENT_TIMESTAMP
         WHERE reference = ? AND status = 'processing'`,
        [transferCode, reference],
      );
      batches.push({ userId: recipient.user_id, reference, status: "pending" });
    } catch (error) {
      console.error(`IntaSend payout ${reference} could not be confirmed.`, error);
      batches.push({ userId: recipient.user_id, reference, status: "processing" });
    }
  }

  return NextResponse.json({
    minimumKes: payoutMinimumKes,
    processed: batches.length,
    batches,
  });
}
