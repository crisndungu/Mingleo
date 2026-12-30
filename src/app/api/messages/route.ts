import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getConversationForPeer } from "@/lib/conversations";
import { openCountries } from "@/lib/data";
import { encryptPrivateMedia } from "@/lib/intasend";
import { savePrivateMedia } from "@/lib/private-media";
import { containsContactDetails, detectImageExtension, scanImageForContactDetails } from "@/lib/safety";
import db from "@/lib/db";

export const runtime = "nodejs";
const MAX_CHAT_IMAGE_BYTES = 5 * 1024 * 1024;

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to view messages." }, { status: 401 });
  if (user.role === "member" && !(openCountries as readonly string[]).includes(user.country)) {
    return NextResponse.json({ error: "Conversation checkout is not available for your country." }, { status: 403 });
  }
  const peerId = Number(new URL(request.url).searchParams.get("person"));
  if (!Number.isSafeInteger(peerId) || peerId < 1) {
    return NextResponse.json({ error: "Choose a valid person." }, { status: 400 });
  }
  const conversation = await getConversationForPeer(user, peerId, false);
  if (!conversation && user.role === "member") {
    return NextResponse.json({ error: "Start a new $5 conversation with this companion.", conversationId: null }, { status: 402 });
  }
  if (!conversation) return NextResponse.json({ error: "This conversation is not available." }, { status: 404 });
  if (conversation.status === "pending_payment") {
    return NextResponse.json(
      {
        error: "Pay $5 to start this conversation.",
        conversationId: conversation.id,
      },
      { status: 402 },
    );
  }
  if (conversation.status !== "active") {
    return NextResponse.json({ error: "This conversation has been completed." }, { status: 410 });
  }
  const messages = await db.queryAll(
    'SELECT id, sender_id AS "senderId", body, reply_to_id AS "replyToId", reply_to_snippet AS "replyToSnippet", image_key AS "imageKey", created_at AS "createdAt" FROM messages WHERE conversation_id = ? ORDER BY id ASC',
    [conversation.id],
  );
  return NextResponse.json({
    messages,
    conversationId: conversation.id,
    conversationKind: conversation.kind,
    adminWarning: (conversation as { admin_warning?: string | null }).admin_warning ?? null,
    memberCompleted: Boolean(conversation.member_completed),
    companionCompleted: Boolean(conversation.companion_completed),
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to send messages." }, { status: 401 });
  if (user.role === "member" && !(openCountries as readonly string[]).includes(user.country)) {
    return NextResponse.json({ error: "Conversation checkout is not available for your country." }, { status: 403 });
  }
  const contentType = request.headers.get("content-type") ?? "";
  let peerId = 0;
  let message = "";
  let rawReplyToId = 0;
  let imageFile: File | null = null;

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    peerId = Number(formData.get("personId"));
    const rawMsg = formData.get("message");
    message = typeof rawMsg === "string" ? rawMsg.trim() : "";
    rawReplyToId = Number(formData.get("replyToId"));
    const rawFile = formData.get("image");
    if (rawFile instanceof File && rawFile.size > 0) {
      imageFile = rawFile;
    }
  } else {
    const body = (await request.json()) as Record<string, unknown>;
    peerId = Number(body.personId);
    message = typeof body.message === "string" ? body.message.trim() : "";
    rawReplyToId = Number(body.replyToId);
  }

  if (!Number.isSafeInteger(peerId) || peerId < 1) {
    return NextResponse.json({ error: "Choose a valid person." }, { status: 400 });
  }
  if ((!message && !imageFile) || message.length > 1000) {
    return NextResponse.json({ error: "Send a message (1–1,000 characters) or attach an image." }, { status: 400 });
  }
  const conversation = await getConversationForPeer(user, peerId, false);
  if (!conversation && user.role === "member") {
    return NextResponse.json({ error: "Pay $5 to start a new conversation." }, { status: 402 });
  }
  if (!conversation) return NextResponse.json({ error: "This conversation is not available." }, { status: 404 });
  if (conversation.status === "pending_payment") {
    return NextResponse.json({ error: "Pay $5 to start this conversation." }, { status: 402 });
  }
  if (conversation.status !== "active" || conversation.member_completed || conversation.companion_completed) {
    return NextResponse.json({ error: "This conversation is being closed and can no longer receive messages." }, { status: 409 });
  }

  const isRegisteredEscort = Boolean(
    await db.queryOne("SELECT 1 FROM creator_profiles WHERE user_id = ? AND escort_enabled = 1", [user.id]),
  );

  if (conversation.kind !== "escort" && message && !isRegisteredEscort) {
    const blockedKind = containsContactDetails(message);
    if (blockedKind) {
      return NextResponse.json(
        {
          error: `${blockedKind} cannot be shared here. Only registered escorts can share contact details.`,
        },
        { status: 400 },
      );
    }
  }

  let imageKey: string | null = null;
  let imageMime: string | null = null;
  if (imageFile) {
    if (imageFile.size > MAX_CHAT_IMAGE_BYTES) {
      return NextResponse.json({ error: "Chat images must be 5 MB or smaller." }, { status: 400 });
    }
    const imageBytes = Buffer.from(await imageFile.arrayBuffer());
    const ext = detectImageExtension(imageFile.type, imageBytes);
    if (!ext) {
      return NextResponse.json({ error: "Only JPG, PNG, and WebP images are supported." }, { status: 400 });
    }
    imageMime = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";

    if (conversation.kind !== "escort" && !isRegisteredEscort) {
      const scan = await scanImageForContactDetails(imageBytes, imageMime);
      if (!scan.scanned) {
        return NextResponse.json(
          {
            error:
              "Photo scanning is not active yet. Add GEMINI_API_KEY (or enable a vision model) to share scanned photos.",
          },
          { status: 503 },
        );
      }
      if (scan.hasContactDetails) {
        return NextResponse.json(
          {
            error:
              "This photo appears to contain contact details (phone number, handle, email, or link), which cannot be shared here.",
          },
          { status: 400 },
        );
      }
    }

    imageKey = randomUUID();
    await savePrivateMedia(imageKey, encryptPrivateMedia(imageBytes));
  }

  let replyToId: number | null = null;
  let replyToSnippet: string | null = null;
  if (Number.isSafeInteger(rawReplyToId) && rawReplyToId > 0) {
    const targetMsg = await db.queryOne<{ id: number; body: string }>(
      "SELECT id, body FROM messages WHERE id = ? AND conversation_id = ?",
      [rawReplyToId, conversation.id],
    );
    if (targetMsg) {
      replyToId = targetMsg.id;
      replyToSnippet = (targetMsg.body || "Photo").slice(0, 140);
    }
  }

  await db.execute(
    "INSERT INTO messages (conversation_id, sender_id, body, reply_to_id, reply_to_snippet, image_key, image_mime) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [conversation.id, user.id, message, replyToId, replyToSnippet, imageKey, imageMime],
  );
  return NextResponse.json({ ok: true }, { status: 201 });
}
