import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isAdminUser } from "@/lib/admin";
import db from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!isAdminUser(user)) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const { id } = await context.params;
  const conversationId = Number(id);
  if (!Number.isSafeInteger(conversationId) || conversationId < 1) {
    return NextResponse.json({ error: "Invalid conversation ID." }, { status: 400 });
  }

  const conversation = await db.queryOne<{
    id: number;
    kind: string;
    status: string;
    adminWarning: string | null;
    memberName: string;
    companionName: string;
  }>(
    `SELECT cv.id, cv.kind, cv.status, cv.admin_warning AS "adminWarning",
            m.display_name AS "memberName", cp.display_name AS "companionName"
     FROM conversations cv
     JOIN users m ON m.id = cv.member_id
     JOIN users cp ON cp.id = cv.companion_id
     WHERE cv.id = ?`,
    [conversationId],
  );
  if (!conversation) {
    return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  }

  const messages = await db.queryAll<{
    id: number;
    senderId: number;
    senderName: string;
    body: string;
    imageKey: string | null;
    replyToSnippet: string | null;
    createdAt: string;
  }>(
    `SELECT msg.id, msg.sender_id AS "senderId", u.display_name AS "senderName",
            msg.body, msg.image_key AS "imageKey", msg.reply_to_snippet AS "replyToSnippet",
            msg.created_at AS "createdAt"
     FROM messages msg
     JOIN users u ON u.id = msg.sender_id
     WHERE msg.conversation_id = ?
     ORDER BY msg.id ASC`,
    [conversationId],
  );

  return NextResponse.json({ conversation, messages });
}
