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

export async function hasEscortUnlockBetween(userA: number, userB: number): Promise<{
  escortId: number;
  viewerId: number;
} | null> {
  const row = await db.queryOne<{ escortId: number; viewerId: number }>(
    `SELECT u.escort_id AS "escortId", u.viewer_id AS "viewerId"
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
    [userA, userB, userB, userA],
  );
  return row ?? null;
}

export async function getConversationForPeer(user: User, peerId: number, create: boolean) {
  const peer = await db.queryOne<{
    id: number;
    role: User["role"];
    membership_active: number;
    membership_expires_at: string | Date | null;
    banned_at: string | Date | null;
  }>(
    `SELECT id, role, membership_active, membership_expires_at, banned_at
     FROM users WHERE id = ?`,
    [peerId],
  );
  if (!peer || peer.id === user.id || peer.banned_at) return null;

  const escortUnlock = await hasEscortUnlockBetween(user.id, peer.id);
  if (escortUnlock) {
    let conversation = await db.queryOne<Conversation>(
      `SELECT id, member_id, companion_id, status, member_completed, companion_completed, kind
       FROM conversations
       WHERE member_id = ? AND companion_id = ? AND kind = 'escort'
       ORDER BY id DESC LIMIT 1`,
      [escortUnlock.viewerId, escortUnlock.escortId],
    );

    if (!conversation) {
      const result = await db.execute(
        "INSERT INTO conversations (member_id, companion_id, status, kind) VALUES (?, ?, 'active', 'escort') RETURNING id",
        [escortUnlock.viewerId, escortUnlock.escortId],
      );
      conversation = await db.queryOne<Conversation>(
        `SELECT id, member_id, companion_id, status, member_completed, companion_completed, kind
         FROM conversations WHERE id = ?`,
        [result.lastInsertRowid],
      );
    }
    return conversation ?? null;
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
  let conversation = await db.queryOne<Conversation>(
    `SELECT id, member_id, companion_id, status, member_completed, companion_completed, kind
     FROM conversations WHERE member_id = ? AND companion_id = ? AND kind = 'companion' AND status != 'completed'
     ORDER BY id DESC LIMIT 1`,
    [memberId, companionId],
  );

  if (!conversation && create && user.role === "member") {
    const status = "pending_payment";
    const result = await db.execute(
      "INSERT INTO conversations (member_id, companion_id, status, kind) VALUES (?, ?, ?, 'companion') RETURNING id",
      [memberId, companionId, status],
    );
    conversation = await db.queryOne<Conversation>(
      `SELECT id, member_id, companion_id, status, member_completed, companion_completed, kind
       FROM conversations WHERE id = ?`,
      [result.lastInsertRowid],
    );
  }
  return conversation ?? null;
}

export async function getConversationById(conversationId: number) {
  return db.queryOne<Conversation>(
    `SELECT id, member_id, companion_id, status, member_completed, companion_completed, kind
     FROM conversations WHERE id = ?`,
    [conversationId],
  );
}
