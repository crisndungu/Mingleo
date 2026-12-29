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
  const payment = db
    .prepare(
      `SELECT user_id, amount, currency, purpose, conversation_id, target_user_id, content_id,
              provider, invoice_id, status
       FROM payments WHERE reference = ?`,
    )
    .get(reference) as
    | {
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
      }
    | undefined;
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

  const activate = db.transaction(() => {
    db.prepare("UPDATE payments SET status = 'success' WHERE reference = ?").run(reference);
    if (payment.purpose === "companion_membership") {
      db.prepare(
        `UPDATE users
         SET membership_active = 1, membership_expires_at = datetime('now', '+6 months')
         WHERE id = ? AND role = 'companion'`,
      ).run(payment.user_id);
    } else if (payment.purpose === "conversation" && payment.conversation_id !== null) {
      db.prepare(
        "UPDATE conversations SET status = 'active', payment_reference = ? WHERE id = ? AND status = 'pending_payment'",
      ).run(reference, payment.conversation_id);
    } else if (payment.purpose === "escort_signup") {
      db.prepare(
        `UPDATE creator_profiles
         SET escort_payment_reference = ?, verification_status = 'pending',
             verification_reference = NULL, verification_job_id = NULL
         WHERE user_id = ? AND escort_enabled = 1`,
      ).run(reference, payment.user_id);
    } else if (payment.purpose === "escort_unlock" && payment.target_user_id !== null) {
      if (payment.target_user_id !== payment.user_id) {
        db.prepare(
          "INSERT OR IGNORE INTO escort_unlocks (escort_id, viewer_id, payment_reference) VALUES (?, ?, ?)",
        ).run(payment.target_user_id, payment.user_id, reference);
      }
    } else if (payment.purpose === "creator_content" && payment.content_id !== null) {
      const unlock = db.prepare(
        "INSERT OR IGNORE INTO content_unlocks (content_id, viewer_id, payment_reference) VALUES (?, ?, ?)",
      ).run(payment.content_id, payment.user_id, reference);
      if (unlock.changes) {
        const content = db.prepare(
          "SELECT creator_id, price_kes FROM creator_content WHERE id = ?",
        ).get(payment.content_id) as { creator_id: number; price_kes: number } | undefined;
        if (content && content.creator_id !== payment.user_id) {
          db.prepare(
            `INSERT INTO creator_earnings (content_unlock_id, creator_id, amount, currency)
             VALUES (?, ?, ?, 'KES')`,
          ).run(unlock.lastInsertRowid, content.creator_id, Math.floor(content.price_kes * 0.7));
        }
      }
    }
  });
  activate();
  return true;
}

export function isCompanionMembershipActive(user: {
  role: string;
  membership_active: number;
  membership_expires_at: string | null;
}) {
  return (
    user.role === "companion" &&
    user.membership_active === 1 &&
    Boolean(user.membership_expires_at) &&
    Date.parse(`${user.membership_expires_at?.replace(" ", "T")}Z`) > Date.now()
  );
}
