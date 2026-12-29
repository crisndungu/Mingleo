import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { openCountries } from "@/lib/data";
import db from "@/lib/db";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to view companion profiles." }, { status: 401 });
  if (
    user.role === "member"
      ? !(openCountries as readonly string[]).includes(user.country)
      : !user.membership_active
  ) {
    return NextResponse.json({ error: "Companion discovery is not available for this account." }, { status: 403 });
  }
  const rows = db
    .prepare(
      `SELECT id, display_name AS name, country, bio, interests
       FROM users
       WHERE role = 'companion' AND membership_active = 1
         AND membership_expires_at > CURRENT_TIMESTAMP
         AND banned_at IS NULL
       ORDER BY created_at DESC`,
    )
    .all() as { id: number; name: string; country: string; bio: string; interests: string }[];
  return NextResponse.json({
    companions: rows.map((person) => ({
      ...person,
      interests: person.interests.split(",").map((interest) => interest.trim()).filter(Boolean),
      initials: person.name
        .split(/\s+/)
        .map((part) => part[0])
        .join("")
        .slice(0, 2)
        .toUpperCase(),
    })),
  });
}
