import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getConversationById } from "@/lib/conversations";
import { companionEarning } from "@/lib/payments";
import db from "@/lib/db";

export const runtime = "nodejs";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to complete a conversation." }, { status: 401 });
  const { id } = await params;
  const conversationId = Number(id);
  if (!Number.isSafeInteger(conversationId) || conversationId < 1) {
    return NextResponse.json({ error: "Choose a valid conversation." }, { status: 400 });
  }
  const conversation = getConversationById(conversationId);
  if (!conversation || (conversation.member_id !== user.id && conversation.companion_id !== user.id)) {
    return NextResponse.json({ error: "This conversation is not available." }, { status: 404 });
  }
  if (conversation.status !== "active") {
    return NextResponse.json({ error: "Only an active conversation can be completed." }, { status: 409 });
  }
  const isMember = conversation.member_id === user.id;
  const updateCompletion = db.transaction(() => {
    db.prepare(
      `UPDATE conversations SET ${isMember ? "member_completed" : "companion_completed"} = 1 WHERE id = ?`,
    ).run(conversationId);
    const latest = getConversationById(conversationId);
    if (!latest) throw new Error("Conversation disappeared during completion.");
    if (latest.member_completed && latest.companion_completed) {
      db.prepare("UPDATE conversations SET status = 'completed' WHERE id = ?").run(conversationId);
      db.prepare(
        "INSERT OR IGNORE INTO earnings (conversation_id, companion_id, amount, currency) VALUES (?, ?, ?, ?)",
      ).run(conversationId, latest.companion_id, companionEarning.amount, companionEarning.currency);
    }
    return getConversationById(conversationId);
  });
  const updated = updateCompletion();
  if (!updated) throw new Error("Conversation disappeared after completion.");

  const completed = updated.status === "completed";
  return NextResponse.json({
    completed,
    waitingForOther: !completed,
    ...(completed && user.role === "companion"
      ? { companionEarningUsd: (companionEarning.amount / 100).toFixed(2) }
      : {}),
  });
}
