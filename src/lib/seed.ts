import "server-only";
import { hashPassword } from "@/lib/auth";
import { encryptPrivateText } from "@/lib/intasend";
import db from "@/lib/db";

async function ensureUser(params: {
  email: string;
  displayName: string;
  country: string;
  role: "member" | "companion";
  bio: string;
  interests: string;
  membershipActive?: boolean;
}) {
  const existing = await db.queryOne<{ id: number }>(
    "SELECT id FROM users WHERE email = ?",
    [params.email.toLowerCase()],
  );
  if (existing) return existing.id;

  const expiresAt = params.membershipActive
    ? new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString()
    : null;

  const result = await db.execute(
    `INSERT INTO users
     (email, password_hash, display_name, country, role, bio, interests, age_confirmed, membership_active, membership_expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?) RETURNING id`,
    [
      params.email.toLowerCase(),
      hashPassword("DemoMingleoPass123!"),
      params.displayName,
      params.country,
      params.role,
      params.bio,
      params.interests,
      params.membershipActive ? 1 : 0,
      expiresAt,
    ],
  );
  return Number(result.lastInsertRowid);
}

export async function ensureDemoCommunitySeeded() {
  const amaraId = await ensureUser({
    email: "amara.demo@mingleo.test",
    displayName: "Amara (Demo)",
    country: "KE",
    role: "companion",
    bio: "Warm listener in Nairobi. Always happy to talk about music, food, and life.",
    interests: "Music, Food, Travel",
    membershipActive: true,
  });

  const liamId = await ensureUser({
    email: "liam.demo@mingleo.test",
    displayName: "Liam (Demo)",
    country: "GB",
    role: "companion",
    bio: "Friendly voice from London for relaxed chats, cinema talk, and good company.",
    interests: "Cinema, Coffee, Books",
    membershipActive: true,
  });

  const zuriId = await ensureUser({
    email: "zuri.demo@mingleo.test",
    displayName: "Zuri (Demo)",
    country: "KE",
    role: "member",
    bio: "Nairobi lifestyle & ring-light creator sharing behind-the-scenes sets.",
    interests: "Photography, Ring light, Fashion",
    membershipActive: false,
  });

  await db.execute(
    `INSERT INTO creator_profiles (user_id, creator_enabled, escort_enabled, city, creator_price_kes, verification_status)
     VALUES (?, 1, 0, 'Nairobi', 250, 'verified')
     ON CONFLICT(user_id) DO UPDATE SET creator_enabled = 1, city = 'Nairobi'`,
    [zuriId],
  );

  const existingPostsRow = await db.queryOne<{ count: number | string }>(
    "SELECT COUNT(*) AS count FROM creator_content WHERE creator_id = ?",
    [zuriId],
  );
  if (Number(existingPostsRow?.count ?? 0) === 0) {
    await db.execute(
      `INSERT INTO creator_content
       (creator_id, title, preview, price_kes, storage_key, media_type, is_view_once, published)
       VALUES (?, 'Golden Hour Ring-Light Set', 'Warm evening portrait series shot in Nairobi', 250, '00000000-0000-4000-8000-000000000001', 'image/jpeg', 1, 1)`,
      [zuriId],
    );
    await db.execute(
      `INSERT INTO creator_content
       (creator_id, title, preview, price_kes, storage_key, media_type, is_view_once, published)
       VALUES (?, 'Weekend Studio Vibes', 'Behind-the-scenes clip & full-resolution photos', 400, '00000000-0000-4000-8000-000000000002', 'image/jpeg', 0, 1)`,
      [zuriId],
    );
  }

  const niaId = await ensureUser({
    email: "nia.demo@mingleo.test",
    displayName: "Nia (Demo)",
    country: "KE",
    role: "member",
    bio: "Verified adult listing in Westlands, Nairobi.",
    interests: "Dining, Art, Travel",
    membershipActive: false,
  });

  let encryptedContact: string | null = null;
  try {
    encryptedContact = encryptPrivateText("+254700000123");
  } catch {
    encryptedContact = null;
  }

  await db.execute(
    `INSERT INTO creator_profiles
     (user_id, creator_enabled, escort_enabled, city, escort_contact_ciphertext, verification_status)
     VALUES (?, 0, 1, 'Nairobi', ?, 'pending')
     ON CONFLICT(user_id) DO NOTHING`,
    [niaId, encryptedContact],
  );

  const reportRow = await db.queryOne<{ count: number | string }>("SELECT COUNT(*) AS count FROM reports");
  if (Number(reportRow?.count ?? 0) === 0) {
    await db.execute(
      `INSERT INTO reports (reporter_id, reported_user_id, reason, details, status)
       VALUES (?, ?, 'Spam or scam', 'Demo safety report so you can test moderation actions in /admin.', 'open')`,
      [liamId, niaId],
    );
  }

  return { amaraId, liamId, zuriId, niaId };
}

export async function seedChatsForUser(userId: number, userRole: "member" | "companion") {
  const { amaraId, liamId } = await ensureDemoCommunitySeeded();

  if (userRole === "member") {
    for (const [companionId, intro] of [
      [amaraId, "Hey! Welcome to Mingleo. How is your day going in Nairobi?"],
      [liamId, "Hi there! Happy to chat whenever you feel like good company."],
    ] as const) {
      const existing = await db.queryOne<{ id: number }>(
        "SELECT id FROM conversations WHERE member_id = ? AND companion_id = ? AND kind = 'companion' LIMIT 1",
        [userId, companionId],
      );

      let convId = existing?.id;
      if (!convId) {
        const res = await db.execute(
          "INSERT INTO conversations (member_id, companion_id, status, kind) VALUES (?, ?, 'active', 'companion') RETURNING id",
          [userId, companionId],
        );
        convId = Number(res.lastInsertRowid);
        await db.execute("INSERT INTO messages (conversation_id, sender_id, body) VALUES (?, ?, ?)", [
          convId,
          companionId,
          intro,
        ]);
        await db.execute("INSERT INTO messages (conversation_id, sender_id, body) VALUES (?, ?, ?)", [
          convId,
          userId,
          "Thanks! Just testing out how Mingleo chat works.",
        ]);
      }
    }
  } else {
    const seekerId = await ensureUser({
      email: "seeker.demo@mingleo.test",
      displayName: "Sam (Demo Seeker)",
      country: "US",
      role: "member",
      bio: "Looking for thoughtful conversation.",
      interests: "Travel, Tech",
    });
    const existing = await db.queryOne<{ id: number }>(
      "SELECT id FROM conversations WHERE member_id = ? AND companion_id = ? AND kind = 'companion' LIMIT 1",
      [seekerId, userId],
    );

    if (!existing) {
      const res = await db.execute(
        "INSERT INTO conversations (member_id, companion_id, status, kind) VALUES (?, ?, 'active', 'companion') RETURNING id",
        [seekerId, userId],
      );
      const convId = Number(res.lastInsertRowid);
      await db.execute("INSERT INTO messages (conversation_id, sender_id, body) VALUES (?, ?, ?)", [
        convId,
        seekerId,
        "Hello! Saw your companion profile and wanted to say hi.",
      ]);
    }
  }
}
