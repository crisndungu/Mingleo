import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getOrCreateGuestToken } from "@/lib/guest";
import { getConversationForPeer } from "@/lib/conversations";
import { intasendRequest, isIntaSendConfigured } from "@/lib/intasend";
import { companionMembershipPrice, conversationPrice } from "@/lib/payments";
import { openCountries } from "@/lib/data";
import db from "@/lib/db";

export const runtime = "nodejs";

type CheckoutResult = {
  url?: string;
  checkout_url?: string;
  invoice_id?: string;
  invoice?: { invoice_id?: string; api_ref?: string };
};

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!isIntaSendConfigured()) {
    return NextResponse.json({ error: "Secure checkout setup is incomplete. Please contact support." }, { status: 503 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid checkout request." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid checkout request." }, { status: 400 });
  }

  // Allow guest checkout specifically for unlocking creator content without signing in
  if (!user && body.purpose === "creator_content") {
    const requestedContentId = Number(body.contentId);
    const guestEmail = typeof body.guestEmail === "string" ? body.guestEmail.trim().toLowerCase() : "";
    if (!Number.isSafeInteger(requestedContentId) || requestedContentId < 1) {
      return NextResponse.json({ error: "Choose an available creator post." }, { status: 400 });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail) || guestEmail.length > 254) {
      return NextResponse.json({ error: "Enter a valid email address for your payment receipt." }, { status: 400 });
    }

    const content = await db.queryOne<{
      creator_id: number;
      price_kes: number;
      published: number;
    }>(
      `SELECT c.creator_id, c.price_kes, c.published
       FROM creator_content c
       JOIN creator_profiles p ON p.user_id = c.creator_id
       JOIN users u ON u.id = c.creator_id
       WHERE c.id = ? AND p.creator_enabled = 1 AND u.banned_at IS NULL`,
      [requestedContentId],
    );
    if (!content || !content.published) {
      return NextResponse.json({ error: "This creator item is not available." }, { status: 404 });
    }

    const guestToken = await getOrCreateGuestToken();
    const existingUnlock = await db.queryOne<{ viewed_at: string | Date | null }>(
      "SELECT viewed_at FROM guest_content_unlocks WHERE content_id = ? AND guest_token = ?",
      [requestedContentId, guestToken],
    );
    if (existingUnlock) {
      return NextResponse.json(
        {
          error: existingUnlock.viewed_at
            ? "This view-once item has already been viewed."
            : "You already unlocked this item. Refresh to view it.",
        },
        { status: 409 },
      );
    }

    const existingPending = await db.queryOne<{ authorization_url: string | null }>(
      `SELECT authorization_url FROM guest_payments
       WHERE content_id = ? AND guest_token = ? AND status = 'pending'
       ORDER BY created_at DESC LIMIT 1`,
      [requestedContentId, guestToken],
    );
    if (existingPending?.authorization_url) {
      return NextResponse.json({ authorizationUrl: existingPending.authorization_url });
    }

    const reference = `mingleo_g_${randomUUID().replaceAll("-", "")}`;
    const appUrl = new URL(process.env.APP_URL ?? "http://localhost:3000").origin;
    let result: CheckoutResult;
    try {
      result = await intasendRequest<CheckoutResult>("/api/v1/checkout/", {
        first_name: "Mingleo",
        last_name: "Guest",
        email: guestEmail,
        host: appUrl,
        amount: content.price_kes,
        currency: "KES",
        api_ref: reference,
        redirect_url: `${appUrl}/api/payments/callback?reference=${encodeURIComponent(reference)}`,
        comment: "Mingleo creator content unlock",
      });
    } catch (error) {
      console.error("IntaSend guest checkout initialization failed.", error);
      return NextResponse.json({ error: "Checkout could not be started. Please try again." }, { status: 502 });
    }

    const authorizationUrl = result.url ?? result.checkout_url;
    const invoiceId = result.invoice?.invoice_id ?? result.invoice_id;
    if (
      typeof authorizationUrl !== "string" ||
      !authorizationUrl.startsWith("https://") ||
      typeof invoiceId !== "string" ||
      !invoiceId
    ) {
      return NextResponse.json({ error: "IntaSend returned an incomplete checkout response." }, { status: 502 });
    }

    await db.execute(
      `INSERT INTO guest_payments
       (reference, guest_token, email, content_id, amount, currency, authorization_url, invoice_id)
       VALUES (?, ?, ?, ?, ?, 'KES', ?, ?)`,
      [reference, guestToken, guestEmail, requestedContentId, content.price_kes, authorizationUrl, invoiceId],
    );
    return NextResponse.json({ authorizationUrl });
  }

  if (!user) return NextResponse.json({ error: "Sign in before starting checkout." }, { status: 401 });

  let purpose:
    | "companion_membership"
    | "conversation"
    | "escort_signup"
    | "escort_unlock"
    | "creator_content";
  let conversationId: number | null = null;
  let targetUserId: number | null = null;
  let contentId: number | null = null;
  let price: { amount: number; currency: string } | null = null;
  let metadata = "Mingleo companion membership";

  if (user.role === "companion" && body.purpose === "companion_membership") {
    if (user.country !== "KE") {
      return NextResponse.json({ error: "Companion membership is currently available in Kenya." }, { status: 400 });
    }
    if (user.membership_active) {
      return NextResponse.json({ error: "Your six-month companion membership is active." }, { status: 409 });
    }
    purpose = "companion_membership";
    price = companionMembershipPrice(user.country);
  } else if (body.purpose === "escort_signup") {
    if (user.country !== "KE" || !user.age_confirmed) {
      return NextResponse.json({ error: "Escort profiles are available to verified adults in Kenya." }, { status: 403 });
    }
    const profile = await db.queryOne<{ escort_enabled: number; escort_payment_reference: string | null }>(
      "SELECT escort_enabled, escort_payment_reference FROM creator_profiles WHERE user_id = ?",
      [user.id],
    );
    if (!profile?.escort_enabled) {
      return NextResponse.json({ error: "Choose the escort profile option before paying the signup fee." }, { status: 400 });
    }
    if (profile.escort_payment_reference) {
      const alreadyPaid = await db.queryOne(
        "SELECT 1 FROM payments WHERE reference = ? AND status = 'success'",
        [profile.escort_payment_reference],
      );
      if (alreadyPaid) {
        return NextResponse.json({ error: "Your escort signup fee has already been paid." }, { status: 409 });
      }
    }
    purpose = "escort_signup";
    price = { amount: 500, currency: "KES" };
    metadata = "Mingleo escort profile signup";
  } else if (body.purpose === "creator_content") {
    const requestedContentId = Number(body.contentId);
    if (!Number.isSafeInteger(requestedContentId) || requestedContentId < 1 || !user.age_confirmed || user.country !== "KE") {
      return NextResponse.json({ error: "Choose an available creator item in Kenya." }, { status: 400 });
    }
    const content = await db.queryOne<{
      creator_id: number;
      price_kes: number;
      is_view_once: number;
      published: number;
    }>(
      `SELECT c.creator_id, c.price_kes, c.is_view_once, c.published
       FROM creator_content c
       JOIN creator_profiles p ON p.user_id = c.creator_id
       WHERE c.id = ? AND p.creator_enabled = 1`,
      [requestedContentId],
    );
    if (!content || !content.published || content.creator_id === user.id) {
      return NextResponse.json({ error: "This creator item is not available." }, { status: 404 });
    }
    const existingUnlock = await db.queryOne<{ viewed_at: string | Date | null }>(
      "SELECT viewed_at FROM content_unlocks WHERE content_id = ? AND viewer_id = ?",
      [requestedContentId, user.id],
    );
    if (existingUnlock) {
      return NextResponse.json({
        error: existingUnlock.viewed_at
          ? "This view-once item has already been viewed."
          : "You already unlocked this item. Open it from your purchased content.",
      }, { status: 409 });
    }
    purpose = "creator_content";
    contentId = requestedContentId;
    price = { amount: content.price_kes, currency: "KES" };
    metadata = "Mingleo view-once creator content";
  } else if (body.purpose === "escort_unlock") {
    const escortId = Number(body.escortId);
    if (!Number.isSafeInteger(escortId) || escortId < 1 || user.country !== "KE") {
      return NextResponse.json({ error: "Choose a valid escort profile in Kenya." }, { status: 400 });
    }
    const escort = await db.queryOne<{
      escort_enabled: number;
      verification_status: string;
      escort_payment_reference: string | null;
    }>(
      `SELECT p.escort_enabled, p.verification_status, p.escort_payment_reference
       FROM creator_profiles p JOIN users u ON u.id = p.user_id
       WHERE p.user_id = ? AND u.age_confirmed = 1
         AND p.profile_photo_key IS NOT NULL`,
      [escortId],
    );
    if (
      !escort?.escort_enabled ||
      escort.verification_status !== "verified" ||
      !escort.escort_payment_reference
    ) {
      return NextResponse.json({ error: "This profile is not available for details access." }, { status: 404 });
    }
    const paidSignup = await db.queryOne(
      "SELECT 1 FROM payments WHERE reference = ? AND status = 'success'",
      [escort.escort_payment_reference],
    );
    if (!paidSignup) {
      return NextResponse.json({ error: "This profile is not available for details access." }, { status: 404 });
    }
    const existingUnlock = await db.queryOne(
      "SELECT 1 FROM escort_unlocks WHERE escort_id = ? AND viewer_id = ?",
      [escortId, user.id],
    );
    if (existingUnlock) {
      return NextResponse.json({ error: "You already have access to this profile’s details." }, { status: 409 });
    }
    purpose = "escort_unlock";
    targetUserId = escortId;
    price = { amount: 300, currency: "KES" };
    metadata = "Mingleo verified profile detail access";
  } else {
    const personId = Number(body.personId);
    if (!Number.isSafeInteger(personId) || personId < 1) {
      return NextResponse.json({ error: "Choose a companion before starting a $5 conversation." }, { status: 400 });
    }
    if (!(openCountries as readonly string[]).includes(user.country)) {
      return NextResponse.json({ error: "Conversation checkout is not available for your country." }, { status: 400 });
    }
    const conversation = await getConversationForPeer(user, personId, true);
    if (!conversation) {
      return NextResponse.json({ error: "That companion or conversation is not available." }, { status: 404 });
    }
    if (conversation.status !== "pending_payment") {
      return NextResponse.json({ error: "This conversation has already been paid for." }, { status: 409 });
    }
    purpose = "conversation";
    conversationId = conversation.id;
    price = conversationPrice;
    metadata = "Mingleo conversation";
  }

  if (!price) {
    return NextResponse.json({ error: "A checkout price is not configured for your account." }, { status: 503 });
  }
  const existingPayment =
    purpose === "conversation"
      ? await db.queryOne<{ authorization_url: string | null }>(
          `SELECT authorization_url FROM payments
           WHERE conversation_id = ? AND provider = 'intasend' AND status = 'pending'
           ORDER BY created_at DESC LIMIT 1`,
          [conversationId],
        )
      : purpose === "creator_content"
        ? await db.queryOne<{ authorization_url: string | null }>(
            `SELECT authorization_url FROM payments
             WHERE content_id = ? AND user_id = ? AND provider = 'intasend' AND status = 'pending'
             ORDER BY created_at DESC LIMIT 1`,
            [contentId, user.id],
          )
        : targetUserId === null
          ? await db.queryOne<{ authorization_url: string | null }>(
              `SELECT authorization_url FROM payments
               WHERE user_id = ? AND purpose = ? AND target_user_id IS NULL
                 AND provider = 'intasend' AND status = 'pending'
               ORDER BY created_at DESC LIMIT 1`,
              [user.id, purpose],
            )
          : await db.queryOne<{ authorization_url: string | null }>(
              `SELECT authorization_url FROM payments
               WHERE user_id = ? AND purpose = ? AND target_user_id = ?
                 AND provider = 'intasend' AND status = 'pending'
               ORDER BY created_at DESC LIMIT 1`,
              [user.id, purpose, targetUserId],
            );
  if (existingPayment?.authorization_url) {
    return NextResponse.json({ authorizationUrl: existingPayment.authorization_url });
  }

  const reference = `mingleo_${randomUUID().replaceAll("-", "")}`;
  const appUrl = new URL(process.env.APP_URL ?? "http://localhost:3000").origin;
  const [firstName, ...lastNameParts] = user.display_name.trim().split(/\s+/);
  let result: CheckoutResult;
  try {
    result = await intasendRequest<CheckoutResult>("/api/v1/checkout/", {
      first_name: firstName || user.display_name,
      last_name: lastNameParts.join(" ") || firstName || user.display_name,
      email: user.email,
      host: appUrl,
      amount: price.amount,
      currency: price.currency,
      api_ref: reference,
      redirect_url: `${appUrl}/api/payments/callback?reference=${encodeURIComponent(reference)}`,
      comment: metadata,
    });
  } catch (error) {
    console.error("IntaSend checkout initialization failed.", error);
    return NextResponse.json({ error: "Checkout could not be started. Please try again." }, { status: 502 });
  }

  const authorizationUrl = result.url ?? result.checkout_url;
  const invoiceId = result.invoice?.invoice_id ?? result.invoice_id;
  if (
    typeof authorizationUrl !== "string" ||
    !authorizationUrl.startsWith("https://") ||
    typeof invoiceId !== "string" ||
    !invoiceId
  ) {
    return NextResponse.json({ error: "IntaSend returned an incomplete checkout response." }, { status: 502 });
  }
  await db.execute(
    `INSERT INTO payments
     (reference, user_id, amount, currency, purpose, conversation_id, target_user_id,
      content_id, authorization_url, provider, invoice_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'intasend', ?)`,
    [reference, user.id, price.amount, price.currency, purpose, conversationId, targetUserId, contentId, authorizationUrl, invoiceId],
  );
  return NextResponse.json({ authorizationUrl });
}
