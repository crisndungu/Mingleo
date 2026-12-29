import "server-only";
import db, { type User } from "@/lib/db";
import { isCompanionMembershipActive } from "@/lib/payments";

export type Conversation = {
  id: number;
  member_id: number;
  companion_id: number;
  status: "pending_payment" | "active" | "completed";
  member_completed: number;
  companion_completed: number;
};

export function getConversationForPeer(user: User, peerId: number, create: boolean) {
  const peer = db
    .prepare(
      `SELECT id, role, membership_active, membership_expires_at
       FROM users WHERE id = ?`,
    )
    .get(peerId) as
    | {
        id: number;
        role: User["role"];
        membership_active: number;
        membership_expires_at: string | null;
      }
    | undefined;
  if (!peer || peer.id === user.id || peer.role === user.role) return null;
  if (
    peer.role === "companion" &&
    !isCompanionMembershipActive({
      role: peer.role,
      membership_active: peer.membership_active,
      membership_expires_at: peer.membership_expires_at,
    })
  ) {
    return null;
  }

  const memberId = user.role === "member" ? user.id : peer.id;
  const companionId = user.role === "companion" ? user.id : peer.id;
  let conversation = db
    .prepare(
      `SELECT id, member_id, companion_id, status, member_completed, companion_completed
       FROM conversations WHERE member_id = ? AND companion_id = ? AND status != 'completed'
       ORDER BY id DESC LIMIT 1`,
    )
    .get(memberId, companionId) as Conversation | undefined;

  if (!conversation && create && user.role === "member") {
    const status = "pending_payment";
    const result = db
      .prepare("INSERT INTO conversations (member_id, companion_id, status) VALUES (?, ?, ?)")
      .run(memberId, companionId, status);
    conversation = db
      .prepare(
        `SELECT id, member_id, companion_id, status, member_completed, companion_completed
         FROM conversations WHERE id = ?`,
      )
      .get(Number(result.lastInsertRowid)) as Conversation;
  }
  return conversation ?? null;
}

export function getConversationById(conversationId: number) {
  return db
    .prepare(
      `SELECT id, member_id, companion_id, status, member_completed, companion_completed
       FROM conversations WHERE id = ?`,
    )
    .get(conversationId) as Conversation | undefined;
}
