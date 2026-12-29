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
  const conversation = await getConversationById(conversationId);
  if (!conversation || (conversation.member_id !== user.id && conversation.companion_id !== user.id)) {
    return NextResponse.json({ error: "This conversation is not available." }, { status: 404 });
  }
  if (conversation.status !== "active") {
    return NextResponse.json({ error: "Only an active conversation can be completed." }, { status: 409 });
  }
  const isMember = conversation.member_id === user.id;
  const updated = await db.transaction(async (tx) => {
    await tx.execute(
      `UPDATE conversations SET ${isMember ? "member_completed" : "companion_completed"} = 1 WHERE id = ?`,
      [conversationId],
    );
    const latest = await tx.queryOne<typeof conversation>(
      `SELECT id, member_id, companion_id, status, member_completed, companion_completed, kind
       FROM conversations WHERE id = ?`,
      [conversationId],
    );
    if (!latest) throw new Error("Conversation disappeared during completion.");
    if (latest.member_completed && latest.companion_completed) {
      await tx.execute("UPDATE conversations SET status = 'completed' WHERE id = ?", [conversationId]);
      await tx.execute(
        `INSERT INTO earnings (conversation_id, companion_id, amount, currency)
         VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING`,
        [conversationId, latest.companion_id, companionEarning.amount, companionEarning.currency],
      );
    }
    return tx.queryOne<typeof conversation>(
      `SELECT id, member_id, companion_id, status, member_completed, companion_completed, kind
       FROM conversations WHERE id = ?`,
      [conversationId],
    );
  });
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
