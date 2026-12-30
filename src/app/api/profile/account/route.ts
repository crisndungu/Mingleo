import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { containsContactDetails } from "@/lib/safety";
import db from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to view your profile." }, { status: 401 });
  const row = await db.queryOne<{ avatarKey: string | null }>(
    'SELECT avatar_key AS "avatarKey" FROM users WHERE id = ?',
    [user.id],
  );
  return NextResponse.json({
    account: {
      id: user.id,
      displayName: user.display_name,
      email: user.email,
      country: user.country,
      role: user.role,
      bio: user.bio,
      interests: user.interests,
      ageConfirmed: Boolean(user.age_confirmed),
      membershipActive: Boolean(user.membership_active),
      hasAvatar: Boolean(row?.avatarKey),
      avatarUpdatedKey: row?.avatarKey ?? null,
    },
  });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to update your profile." }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid profile update." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid profile update." }, { status: 400 });
  }

  const displayName = typeof body.displayName === "string" ? body.displayName.trim() : user.display_name;
  const bio = typeof body.bio === "string" ? body.bio.trim() : user.bio;
  const interests = typeof body.interests === "string" ? body.interests.trim() : user.interests;
  const gender =
    body.gender === "male" || body.gender === "female" || body.gender === "unspecified"
      ? body.gender
      : (user.gender ?? "unspecified");

  if (displayName.length < 2 || displayName.length > 50) {
    return NextResponse.json({ error: "Display name must be between 2 and 50 characters." }, { status: 400 });
  }
  if (bio.length > 240) {
    return NextResponse.json({ error: "Bio must be 240 characters or fewer." }, { status: 400 });
  }
  if (interests.length > 160) {
    return NextResponse.json({ error: "Interests must be 160 characters or fewer." }, { status: 400 });
  }
  const isRegisteredEscort = Boolean(
    await db.queryOne("SELECT 1 FROM creator_profiles WHERE user_id = ? AND escort_enabled = 1", [user.id]),
  );
  if (!isRegisteredEscort) {
    const blockedKind = containsContactDetails(bio) ?? containsContactDetails(interests);
    if (blockedKind) {
      return NextResponse.json(
        { error: `${blockedKind} cannot be shared in your profile unless you are also registered as an escort.` },
        { status: 400 },
      );
    }
  }

  await db.execute("UPDATE users SET display_name = ?, bio = ?, interests = ?, gender = ? WHERE id = ?", [
    displayName,
    bio,
    interests,
    gender,
    user.id,
  ]);

  return NextResponse.json({
    saved: true,
    account: {
      id: user.id,
      displayName,
      bio,
      interests,
      gender,
    },
  });
}
