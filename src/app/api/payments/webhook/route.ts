import { NextResponse } from "next/server";
import { intasendRequest } from "@/lib/intasend";
import { activateVerifiedPayment } from "@/lib/payments";
import db from "@/lib/db";

export const runtime = "nodejs";

function objectValue(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export async function POST(request: Request) {
  let event: Record<string, unknown> | null;
  try {
    event = objectValue(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 });
  }
  if (!event) return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 });

  const data = objectValue(event.data) ?? event;
  const invoice = objectValue(data.invoice);
  const invoiceIdValue = data.invoice_id ?? invoice?.invoice_id;
  const referenceValue = data.api_ref ?? invoice?.api_ref;
  const invoiceId = typeof invoiceIdValue === "string" ? invoiceIdValue : undefined;
  const reference = typeof referenceValue === "string" ? referenceValue : undefined;
  if (reference) {
    const payout = db.prepare(
      `SELECT id, reference, transfer_code, amount, currency, status
       FROM payout_batches WHERE reference = ?`,
    ).get(reference) as
      | {
          id: number;
          reference: string;
          transfer_code: string | null;
          amount: number;
          currency: string;
          status: string;
        }
      | undefined;
    if (payout) {
      const result = await intasendRequest<Record<string, unknown>>(
        "/api/v1/send-money/status/",
        { api_ref: payout.reference, tracking_id: payout.transfer_code ?? payout.reference },
        { secret: true },
      );
      const transactionRows = Array.isArray(result.transactions) ? result.transactions : [];
      const verifiedTransfer =
        objectValue(result.transaction) ??
        objectValue(transactionRows[0]) ??
        objectValue(result.data) ??
        result;
      const verifiedReference = verifiedTransfer.api_ref;
      const verifiedAmount = Number(verifiedTransfer.amount ?? verifiedTransfer.value);
      const verifiedCurrency = verifiedTransfer.currency;
      const state = String(verifiedTransfer.state ?? verifiedTransfer.status ?? "").toUpperCase();
      if (
        (verifiedReference !== undefined && verifiedReference !== payout.reference) ||
        verifiedAmount !== payout.amount ||
        verifiedCurrency !== payout.currency
      ) {
        return NextResponse.json({ error: "Payout status does not match the recorded batch." }, { status: 400 });
      }
      const reconcile = db.transaction(() => {
        if (["COMPLETE", "SUCCESS", "SUCCESSFUL"].includes(state) && ["processing", "pending"].includes(payout.status)) {
          db.prepare(
            "UPDATE payout_batches SET status = 'success', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
          ).run(payout.id);
          db.prepare(
            `UPDATE earnings SET status = 'paid'
             WHERE id IN (SELECT earning_id FROM payout_items WHERE payout_batch_id = ?)`,
          ).run(payout.id);
          db.prepare(
            `UPDATE creator_earnings SET status = 'paid'
             WHERE id IN (SELECT creator_earning_id FROM creator_payout_items WHERE payout_batch_id = ?)`,
          ).run(payout.id);
        } else if (["FAILED", "REJECTED"].includes(state) && ["processing", "pending"].includes(payout.status)) {
          db.prepare(
            "UPDATE payout_batches SET status = 'failed', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
          ).run(payout.id);
        } else if (state === "REVERSED" && payout.status === "success") {
          db.prepare(
            "UPDATE payout_batches SET status = 'reversed', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
          ).run(payout.id);
          db.prepare(
            `UPDATE earnings SET status = 'pending'
             WHERE id IN (SELECT earning_id FROM payout_items WHERE payout_batch_id = ?)`,
          ).run(payout.id);
          db.prepare(
            `UPDATE creator_earnings SET status = 'pending'
             WHERE id IN (SELECT creator_earning_id FROM creator_payout_items WHERE payout_batch_id = ?)`,
          ).run(payout.id);
        }
      });
      reconcile();
      return NextResponse.json({ received: true });
    }
  }

  const payment = invoiceId
    ? (db
        .prepare("SELECT reference FROM payments WHERE invoice_id = ? AND provider = 'intasend'")
        .get(invoiceId) as { reference: string } | undefined)
    : reference
      ? (db
          .prepare("SELECT reference FROM payments WHERE reference = ? AND provider = 'intasend'")
          .get(reference) as { reference: string } | undefined)
      : undefined;
  if (!payment || !invoiceId) {
    return NextResponse.json({ error: "Webhook does not match an IntaSend payment." }, { status: 400 });
  }

  await activateVerifiedPayment(payment.reference, { invoiceId });
  return NextResponse.json({ received: true });
}
