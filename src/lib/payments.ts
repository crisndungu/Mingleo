import "server-only";
import { intasendRequest } from "@/lib/intasend";
import db from "@/lib/db";

export const conversationPrice = { amount: 5, currency: "USD" };
export const companionEarning = { amount: 200, currency: "USD" };
export const payoutMinimumKes = 1500;

export function companionMembershipPrice(country: string) {
  return country === "KE" ? { amount: 299, currency: "KES" } : null;
}

type IntaSendInvoice = {
  invoice_id?: string;
  api_ref?: string;
  state?: string;
  value?: string | number;
  currency?: string;
  invoice?: IntaSendInvoice;
};

function invoiceFrom(result: IntaSendInvoice) {
  return result.invoice ?? result;
}

export async function activateVerifiedPayment(
  reference: string,
  callback?: { invoiceId?: string; checkoutId?: string; signature?: string },
) {
  const payment = await db.queryOne<{
    user_id: number;
    amount: number;
    currency: string;
    purpose: string;
    conversation_id: number | null;
    target_user_id: number | null;
    content_id: number | null;
    provider: string;
    invoice_id: string | null;
    status: string;
  }>(
    `SELECT user_id, amount, currency, purpose, conversation_id, target_user_id, content_id,
            provider, invoice_id, status
     FROM payments WHERE reference = ?`,
    [reference],
  );
  if (!payment || payment.provider !== "intasend") return false;
  if (payment.status === "success") return true;

  const invoiceId = callback?.invoiceId ?? payment.invoice_id;
  if (!invoiceId || (payment.invoice_id && payment.invoice_id !== invoiceId)) return false;
  const statusPayload: Record<string, unknown> = { invoice_id: invoiceId };
  if (callback?.checkoutId && callback.signature) {
    statusPayload.checkout_id = callback.checkoutId;
    statusPayload.signature = callback.signature;
  }
  const result = await intasendRequest<IntaSendInvoice>(
    "/api/v1/payment/status/",
    statusPayload,
  );
  const invoice = invoiceFrom(result);
  if (
    invoice.invoice_id !== invoiceId ||
    invoice.api_ref !== reference ||
    invoice.state?.toUpperCase() !== "COMPLETE" ||
    Number(invoice.value) !== payment.amount ||
    invoice.currency !== payment.currency
  ) {
    return false;
  }

  const sixMonthsLater = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString();

  await db.transaction(async (tx) => {
    await tx.execute("UPDATE payments SET status = 'success' WHERE reference = ?", [reference]);
    if (payment.purpose === "companion_membership") {
      await tx.execute(
        `UPDATE users
         SET membership_active = 1, membership_expires_at = ?
         WHERE id = ? AND role = 'companion'`,
        [sixMonthsLater, payment.user_id],
      );
    } else if (payment.purpose === "conversation" && payment.conversation_id !== null) {
      await tx.execute(
        "UPDATE conversations SET status = 'active', payment_reference = ? WHERE id = ? AND status = 'pending_payment'",
        [reference, payment.conversation_id],
      );
    } else if (payment.purpose === "escort_signup") {
      await tx.execute(
        `UPDATE creator_profiles
         SET escort_payment_reference = ?, verification_status = 'pending',
             verification_reference = NULL, verification_job_id = NULL
         WHERE user_id = ? AND escort_enabled = 1`,
        [reference, payment.user_id],
      );
    } else if (payment.purpose === "escort_unlock" && payment.target_user_id !== null) {
      if (payment.target_user_id !== payment.user_id) {
        await tx.execute(
          `INSERT INTO escort_unlocks (escort_id, viewer_id, payment_reference)
           VALUES (?, ?, ?) ON CONFLICT DO NOTHING`,
          [payment.target_user_id, payment.user_id, reference],
        );
      }
    } else if (payment.purpose === "creator_content" && payment.content_id !== null) {
      const unlock = await tx.execute(
        `INSERT INTO content_unlocks (content_id, viewer_id, payment_reference)
         VALUES (?, ?, ?) ON CONFLICT DO NOTHING RETURNING id`,
        [payment.content_id, payment.user_id, reference],
      );
      if (unlock.changes && unlock.lastInsertRowid) {
        const content = await tx.queryOne<{ creator_id: number; price_kes: number }>(
          "SELECT creator_id, price_kes FROM creator_content WHERE id = ?",
          [payment.content_id],
        );
        if (content && content.creator_id !== payment.user_id) {
          await tx.execute(
            `INSERT INTO creator_earnings (content_unlock_id, creator_id, amount, currency)
             VALUES (?, ?, ?, 'KES')`,
            [unlock.lastInsertRowid, content.creator_id, Math.floor(content.price_kes * 0.7)],
          );
        }
      }
    }
  });
  return true;
}

export function isCompanionMembershipActive(user: {
  role: string;
  membership_active: number;
  membership_expires_at: string | Date | null;
}) {
  if (user.role !== "companion" || user.membership_active !== 1 || !user.membership_expires_at) {
    return false;
  }
  const timestamp =
    user.membership_expires_at instanceof Date
      ? user.membership_expires_at.getTime()
      : Date.parse(
          user.membership_expires_at.includes("T")
            ? user.membership_expires_at
            : `${user.membership_expires_at.replace(" ", "T")}Z`,
        );
  return timestamp > Date.now();
}
