import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getConversationForPeer } from "@/lib/conversations";
import { openCountries } from "@/lib/data";
import { containsPhoneNumber } from "@/lib/safety";
import db from "@/lib/db";

export const runtime = "nodejs";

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
    'SELECT id, sender_id AS "senderId", body, reply_to_id AS "replyToId", reply_to_snippet AS "replyToSnippet", created_at AS "createdAt" FROM messages WHERE conversation_id = ? ORDER BY id ASC',
    [conversation.id],
  );
  return NextResponse.json({
    messages,
    conversationId: conversation.id,
    conversationKind: conversation.kind,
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
  const body = (await request.json()) as Record<string, unknown>;
  const peerId = Number(body.personId);
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!Number.isSafeInteger(peerId) || peerId < 1) {
    return NextResponse.json({ error: "Choose a valid person." }, { status: 400 });
  }
  if (!message || message.length > 1000) {
    return NextResponse.json({ error: "Messages must be between 1 and 1,000 characters." }, { status: 400 });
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

  if (conversation.kind !== "escort" && containsPhoneNumber(message)) {
    const isRegisteredEscort = Boolean(
      await db.queryOne("SELECT 1 FROM creator_profiles WHERE user_id = ? AND escort_enabled = 1", [user.id]),
    );
    if (!isRegisteredEscort) {
      return NextResponse.json(
        {
          error:
            "Phone numbers cannot be shared here. Creators can only share numbers if also registered as an escort.",
        },
        { status: 400 },
      );
    }
  }

  const rawReplyToId = Number(body.replyToId);
  let replyToId: number | null = null;
  let replyToSnippet: string | null = null;
  if (Number.isSafeInteger(rawReplyToId) && rawReplyToId > 0) {
    const targetMsg = await db.queryOne<{ id: number; body: string }>(
      "SELECT id, body FROM messages WHERE id = ? AND conversation_id = ?",
      [rawReplyToId, conversation.id],
    );
    if (targetMsg) {
      replyToId = targetMsg.id;
      replyToSnippet = targetMsg.body.slice(0, 140);
    }
  }

  await db.execute(
    "INSERT INTO messages (conversation_id, sender_id, body, reply_to_id, reply_to_snippet) VALUES (?, ?, ?, ?, ?)",
    [conversation.id, user.id, message, replyToId, replyToSnippet],
  );
  return NextResponse.json({ ok: true }, { status: 201 });
}
