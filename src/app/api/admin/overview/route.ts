import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isAdminUser } from "@/lib/admin";
import db from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!isAdminUser(user)) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const reports = db
    .prepare(
      `SELECT
        r.id,
        r.reason,
        r.details,
        r.status,
        r.admin_note AS adminNote,
        r.conversation_id AS conversationId,
        CASE WHEN r.evidence_key IS NOT NULL THEN 1 ELSE 0 END AS hasEvidence,
        r.created_at AS createdAt,
        r.reviewed_at AS reviewedAt,
        rep.id AS reporterId,
        rep.display_name AS reporterName,
        rep.email AS reporterEmail,
        tar.id AS reportedUserId,
        tar.display_name AS reportedUserName,
        tar.email AS reportedUserEmail,
        tar.role AS reportedUserRole,
        tar.banned_at AS reportedUserBannedAt
      FROM reports r
      JOIN users rep ON rep.id = r.reporter_id
      JOIN users tar ON tar.id = r.reported_user_id
      ORDER BY CASE WHEN r.status = 'open' THEN 0 ELSE 1 END, r.created_at DESC, r.id DESC`,
    )
    .all();

  const users = db
    .prepare(
      `SELECT
        u.id,
        u.display_name AS displayName,
        u.email,
        u.country,
        u.role,
        u.membership_active AS membershipActive,
        u.is_admin AS isAdmin,
        u.banned_at AS bannedAt,
        u.banned_reason AS bannedReason,
        u.created_at AS createdAt,
        COALESCE(p.creator_enabled, 0) AS creatorEnabled,
        COALESCE(p.escort_enabled, 0) AS escortEnabled,
        COALESCE(p.verification_status, 'not_started') AS verificationStatus,
        CASE WHEN p.profile_photo_key IS NOT NULL THEN 1 ELSE 0 END AS hasProfilePhoto,
        (SELECT COUNT(*) FROM creator_content c WHERE c.creator_id = u.id) AS postCount,
        (SELECT COUNT(*) FROM reports r WHERE r.reported_user_id = u.id) AS reportCount
      FROM users u
      LEFT JOIN creator_profiles p ON p.user_id = u.id
      ORDER BY u.created_at DESC, u.id DESC`,
    )
    .all();

  return NextResponse.json({ reports, users });
}
