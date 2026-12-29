import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import db from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to see your conversations." }, { status: 401 });
  if (user.role === "member" && !["KE", "NG", "US"].includes(user.country)) {
    return NextResponse.json({ error: "Conversation checkout is not available for your country." }, { status: 403 });
  }
  const rows =
    user.role === "member"
      ? (db
          .prepare(
            `SELECT id, display_name AS name, country, bio, interests
             FROM users
             WHERE role = 'companion' AND membership_active = 1
               AND membership_expires_at > CURRENT_TIMESTAMP
             ORDER BY created_at DESC`,
          )
          .all() as { id: number; name: string; country: string; bio: string; interests: string }[])
      : (db
          .prepare(
            `SELECT DISTINCT u.id, u.display_name AS name, u.country, u.bio, u.interests
             FROM conversations c
             JOIN users u ON u.id = c.member_id
             WHERE c.companion_id = ? AND c.status = 'active' ORDER BY u.display_name`,
          )
          .all(user.id) as { id: number; name: string; country: string; bio: string; interests: string }[]);
  return NextResponse.json({
    people: rows.map((person) => ({
      ...person,
      initials: person.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase(),
    })),
  });
}
