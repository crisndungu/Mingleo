import { NextResponse } from "next/server";
import { activateVerifiedPayment } from "@/lib/payments";
import db from "@/lib/db";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const reference = url.searchParams.get("reference") ?? url.searchParams.get("api_ref");
  const invoiceId = url.searchParams.get("invoice_id") ?? undefined;
  const checkoutId = url.searchParams.get("checkout_id") ?? undefined;
  const signature = url.searchParams.get("signature") ?? undefined;
  const payment = reference
    ? await db.queryOne<{
        reference: string;
        purpose: string;
        conversation_id: number | null;
        target_user_id: number | null;
        content_id: number | null;
      }>(
        "SELECT reference, purpose, conversation_id, target_user_id, content_id FROM payments WHERE reference = ?",
        [reference],
      )
    : invoiceId
      ? await db.queryOne<{
          reference: string;
          purpose: string;
          conversation_id: number | null;
          target_user_id: number | null;
          content_id: number | null;
        }>(
          "SELECT reference, purpose, conversation_id, target_user_id, content_id FROM payments WHERE invoice_id = ?",
          [invoiceId],
        )
      : undefined;
  if (!payment || payment.reference.length > 100) {
    const guestPayment = reference
      ? await db.queryOne<{ reference: string; content_id: number }>(
          "SELECT reference, content_id FROM guest_payments WHERE reference = ?",
          [reference],
        )
      : invoiceId
        ? await db.queryOne<{ reference: string; content_id: number }>(
            "SELECT reference, content_id FROM guest_payments WHERE invoice_id = ?",
            [invoiceId],
          )
        : undefined;
    if (!guestPayment || guestPayment.reference.length > 100) {
      return NextResponse.redirect(new URL("/?payment=failed", url.origin));
    }
    const guestVerified = await activateVerifiedPayment(guestPayment.reference, {
      invoiceId,
      checkoutId,
      signature,
    });
    if (guestVerified) {
      const content = await db.queryOne<{ creator_id: number }>(
        "SELECT creator_id FROM creator_content WHERE id = ?",
        [guestPayment.content_id],
      );
      if (content) {
        return NextResponse.redirect(
          new URL(`/creators/${content.creator_id}/posts/${guestPayment.content_id}?unlocked=1`, url.origin),
        );
      }
      return NextResponse.redirect(new URL("/creators?unlocked=1", url.origin));
    }
    return NextResponse.redirect(new URL("/creators?payment=failed", url.origin));
  }

  const verified = await activateVerifiedPayment(payment.reference, { invoiceId, checkoutId, signature });
  if (verified && payment.purpose === "conversation" && payment.conversation_id !== null) {
    const conversation = await db.queryOne<{ companion_id: number }>(
      "SELECT companion_id FROM conversations WHERE id = ?",
      [payment.conversation_id],
    );
    if (conversation) {
      return NextResponse.redirect(
        new URL(`/inbox?person=${conversation.companion_id}&payment=success`, url.origin),
      );
    }
  }
  if (verified && payment.purpose === "escort_unlock" && payment.target_user_id !== null) {
    return NextResponse.redirect(
      new URL(`/escorts/${payment.target_user_id}?unlocked=1`, url.origin),
    );
  }
  if (verified && payment.purpose === "creator_content" && payment.content_id !== null) {
    return NextResponse.redirect(new URL("/creators?unlocked=1", url.origin));
  }
  return NextResponse.redirect(
    new URL(verified ? "/dashboard?payment=success" : "/?payment=failed", url.origin),
  );
}
