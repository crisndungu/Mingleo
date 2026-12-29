import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { openCountries } from "@/lib/data";
import db from "@/lib/db";

export const runtime = "nodejs";

type ContactRow = {
  id: number;
  name: string;
  country: string;
  bio: string;
  interests: string;
  kind: "companion" | "escort";
};

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to see your conversations." }, { status: 401 });
  if (user.role === "member" && !(openCountries as readonly string[]).includes(user.country)) {
    return NextResponse.json({ error: "Conversation checkout is not available for your country." }, { status: 403 });
  }

  const companionContacts =
    user.role === "member"
      ? (db
          .prepare(
            `SELECT id, display_name AS name, country, bio, interests, 'companion' AS kind
             FROM users
             WHERE role = 'companion' AND membership_active = 1
               AND membership_expires_at > CURRENT_TIMESTAMP
               AND banned_at IS NULL
             ORDER BY created_at DESC`,
          )
          .all() as ContactRow[])
      : (db
          .prepare(
            `SELECT DISTINCT u.id, u.display_name AS name, u.country, u.bio, u.interests, 'companion' AS kind
             FROM conversations c
             JOIN users u ON u.id = c.member_id
             WHERE c.companion_id = ? AND c.kind = 'companion' AND c.status = 'active'
               AND u.banned_at IS NULL
             ORDER BY u.display_name`,
          )
          .all(user.id) as ContactRow[]);

  // Escorts unlocked by this user (buyer -> escort) + buyers who unlocked this user (escort -> buyer)
  const unlockedEscorts = db
    .prepare(
      `SELECT DISTINCT u.id, u.display_name AS name, u.country, u.bio, u.interests, 'escort' AS kind
       FROM escort_unlocks x
       JOIN users u ON u.id = x.escort_id
       JOIN creator_profiles p ON p.user_id = u.id
       WHERE x.viewer_id = ? AND p.escort_enabled = 1 AND p.verification_status = 'verified'
         AND u.banned_at IS NULL`,
    )
    .all(user.id) as ContactRow[];

  const escortBuyers = db
    .prepare(
      `SELECT DISTINCT u.id, u.display_name AS name, u.country, u.bio, u.interests, 'escort' AS kind
       FROM escort_unlocks x
       JOIN users u ON u.id = x.viewer_id
       WHERE x.escort_id = ? AND u.banned_at IS NULL`,
    )
    .all(user.id) as ContactRow[];

  const merged = new Map<number, ContactRow>();
  for (const row of [...unlockedEscorts, ...escortBuyers, ...companionContacts]) {
    if (!merged.has(row.id)) {
      merged.set(row.id, row);
    }
  }

  return NextResponse.json({
    people: Array.from(merged.values()).map((person) => ({
      ...person,
      initials: person.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase(),
    })),
  });
}
