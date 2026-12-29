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
  kind: "companion" | "escort";
};

export function hasEscortUnlockBetween(userA: number, userB: number): {
  escortId: number;
  viewerId: number;
} | null {
  const row = db
    .prepare(
      `SELECT u.escort_id AS escortId, u.viewer_id AS viewerId
       FROM escort_unlocks u
       JOIN creator_profiles p ON p.user_id = u.escort_id
       JOIN users e ON e.id = u.escort_id
       JOIN users v ON v.id = u.viewer_id
       WHERE p.escort_enabled = 1
         AND p.verification_status = 'verified'
         AND e.banned_at IS NULL
         AND v.banned_at IS NULL
         AND ((u.escort_id = ? AND u.viewer_id = ?) OR (u.escort_id = ? AND u.viewer_id = ?))
       LIMIT 1`,
    )
    .get(userA, userB, userB, userA) as { escortId: number; viewerId: number } | undefined;
  return row ?? null;
}

export function getConversationForPeer(user: User, peerId: number, create: boolean) {
  const peer = db
    .prepare(
      `SELECT id, role, membership_active, membership_expires_at, banned_at
       FROM users WHERE id = ?`,
    )
    .get(peerId) as
    | {
        id: number;
        role: User["role"];
        membership_active: number;
        membership_expires_at: string | null;
        banned_at: string | null;
      }
    | undefined;
  if (!peer || peer.id === user.id || peer.banned_at) return null;

  // Check if there is an unlocked escort relationship between these two users first.
  const escortUnlock = hasEscortUnlockBetween(user.id, peer.id);
  if (escortUnlock) {
    let conversation = db
      .prepare(
        `SELECT id, member_id, companion_id, status, member_completed, companion_completed, kind
         FROM conversations
         WHERE member_id = ? AND companion_id = ? AND kind = 'escort'
         ORDER BY id DESC LIMIT 1`,
      )
      .get(escortUnlock.viewerId, escortUnlock.escortId) as Conversation | undefined;

    if (!conversation) {
      const result = db
        .prepare(
          "INSERT INTO conversations (member_id, companion_id, status, kind) VALUES (?, ?, 'active', 'escort')",
        )
        .run(escortUnlock.viewerId, escortUnlock.escortId);
      conversation = db
        .prepare(
          `SELECT id, member_id, companion_id, status, member_completed, companion_completed, kind
           FROM conversations WHERE id = ?`,
        )
        .get(Number(result.lastInsertRowid)) as Conversation;
    }
    return conversation;
  }

  if (peer.role === user.role) return null;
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
      `SELECT id, member_id, companion_id, status, member_completed, companion_completed, kind
       FROM conversations WHERE member_id = ? AND companion_id = ? AND kind = 'companion' AND status != 'completed'
       ORDER BY id DESC LIMIT 1`,
    )
    .get(memberId, companionId) as Conversation | undefined;

  if (!conversation && create && user.role === "member") {
    const status = "pending_payment";
    const result = db
      .prepare("INSERT INTO conversations (member_id, companion_id, status, kind) VALUES (?, ?, ?, 'companion')")
      .run(memberId, companionId, status);
    conversation = db
      .prepare(
        `SELECT id, member_id, companion_id, status, member_completed, companion_completed, kind
         FROM conversations WHERE id = ?`,
      )
      .get(Number(result.lastInsertRowid)) as Conversation;
  }
  return conversation ?? null;
}

export function getConversationById(conversationId: number) {
  return db
    .prepare(
      `SELECT id, member_id, companion_id, status, member_completed, companion_completed, kind
       FROM conversations WHERE id = ?`,
    )
    .get(conversationId) as Conversation | undefined;
}
