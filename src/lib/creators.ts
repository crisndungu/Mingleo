import "server-only";
import db from "@/lib/db";

export type DiscoverableCreator = {
  id: number;
  name: string;
  country: string;
  city: string;
  bio: string;
  interests: string[];
  postCount: number;
  startingPriceKes: number;
  latestPostAt: string;
  latestTitle: string;
  hasAvatar: boolean;
  smileVerified: boolean;
};

export type DiscoverablePost = {
  id: number;
  title: string;
  preview: string;
  priceKes: number;
  mediaKind: "image" | "video" | "media";
  isViewOnce: boolean;
  createdAt: string;
};

export type CommunitySpotlightMember = {
  id: number;
  name: string;
  country: string;
  city: string;
  bio: string;
  interests: string[];
  hasAvatar: boolean;
  smileVerified: boolean;
  badge: string;
  href: string;
};

type RawCreatorRow = {
  id: number;
  name: string;
  country: string;
  city: string;
  bio: string;
  interests: string;
  postCount: number | string;
  startingPriceKes: number | string;
  latestPostAt: string | Date;
  latestTitle: string;
  hasAvatar: number;
  smileVerified: number;
};

function toIsoString(value: string | Date): string {
  if (value instanceof Date) return value.toISOString();
  return value.includes("T") ? value : `${value.replace(" ", "T")}Z`;
}

function mapCreatorRow(row: RawCreatorRow): DiscoverableCreator {
  return {
    id: row.id,
    name: row.name,
    country: row.country,
    city: row.city,
    bio: row.bio,
    interests: row.interests
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
    postCount: Number(row.postCount),
    startingPriceKes: Number(row.startingPriceKes),
    latestPostAt: toIsoString(row.latestPostAt),
    latestTitle: row.latestTitle,
    hasAvatar: Boolean(row.hasAvatar),
    smileVerified: Boolean(row.smileVerified),
  };
}

export async function getDiscoverableCreators(limit?: number): Promise<DiscoverableCreator[]> {
  const safeLimit = limit && Number.isSafeInteger(limit) && limit > 0 ? limit : null;
  const sql = `
    SELECT
      u.id,
      u.display_name AS name,
      u.country,
      p.city,
      u.bio,
      u.interests,
      CASE WHEN u.avatar_key IS NOT NULL THEN 1 ELSE 0 END AS "hasAvatar",
      CASE WHEN p.verification_status = 'verified' THEN 1 ELSE 0 END AS "smileVerified",
      COUNT(c.id) AS "postCount",
      MIN(c.price_kes) AS "startingPriceKes",
      MAX(c.created_at) AS "latestPostAt",
      (
        SELECT c2.title
        FROM creator_content c2
        WHERE c2.creator_id = u.id AND c2.published = 1
        ORDER BY c2.created_at DESC, c2.id DESC
        LIMIT 1
      ) AS "latestTitle"
    FROM creator_profiles p
    JOIN users u ON u.id = p.user_id
    JOIN creator_content c ON c.creator_id = u.id AND c.published = 1
    WHERE p.creator_enabled = 1
      AND u.age_confirmed = 1
      AND u.banned_at IS NULL
    GROUP BY u.id, u.display_name, u.country, p.city, u.bio, u.interests, u.avatar_key, p.verification_status
    ORDER BY "latestPostAt" DESC, u.id DESC
    ${safeLimit ? "LIMIT ?" : ""}
  `;
  const rows = await db.queryAll<RawCreatorRow>(sql, safeLimit ? [safeLimit] : []);
  return rows.map(mapCreatorRow);
}

export async function getDiscoverableCreatorById(creatorId: number): Promise<{
  creator: DiscoverableCreator;
  posts: DiscoverablePost[];
} | null> {
  if (!Number.isSafeInteger(creatorId) || creatorId < 1) return null;

  const row = await db.queryOne<RawCreatorRow>(
    `SELECT
      u.id,
      u.display_name AS name,
      u.country,
      p.city,
      u.bio,
      u.interests,
      CASE WHEN u.avatar_key IS NOT NULL THEN 1 ELSE 0 END AS "hasAvatar",
      CASE WHEN p.verification_status = 'verified' THEN 1 ELSE 0 END AS "smileVerified",
      COUNT(c.id) AS "postCount",
      MIN(c.price_kes) AS "startingPriceKes",
      MAX(c.created_at) AS "latestPostAt",
      (
        SELECT c2.title
        FROM creator_content c2
        WHERE c2.creator_id = u.id AND c2.published = 1
        ORDER BY c2.created_at DESC, c2.id DESC
        LIMIT 1
      ) AS "latestTitle"
    FROM creator_profiles p
    JOIN users u ON u.id = p.user_id
    JOIN creator_content c ON c.creator_id = u.id AND c.published = 1
    WHERE u.id = ?
      AND p.creator_enabled = 1
      AND u.age_confirmed = 1
      AND u.banned_at IS NULL
    GROUP BY u.id, u.display_name, u.country, p.city, u.bio, u.interests, u.avatar_key, p.verification_status`,
    [creatorId],
  );

  if (!row) return null;

  const rawPosts = await db.queryAll<{
    id: number;
    title: string;
    preview: string;
    priceKes: number;
    mediaType: string;
    isViewOnce: number;
    createdAt: string | Date;
  }>(
    `SELECT id, title, preview, price_kes AS "priceKes", media_type AS "mediaType",
            is_view_once AS "isViewOnce", created_at AS "createdAt"
     FROM creator_content
     WHERE creator_id = ? AND published = 1
     ORDER BY created_at DESC, id DESC`,
    [creatorId],
  );

  return {
    creator: mapCreatorRow(row),
    posts: rawPosts.map((post) => ({
      id: post.id,
      title: post.title,
      preview: post.preview,
      priceKes: post.priceKes,
      mediaKind: post.mediaType.startsWith("image/")
        ? "image"
        : post.mediaType.startsWith("video/")
          ? "video"
          : "media",
      isViewOnce: Boolean(post.isViewOnce),
      createdAt: toIsoString(post.createdAt),
    })),
  };
}

export async function getCommunitySpotlight(limit = 4): Promise<CommunitySpotlightMember[]> {
  const rows = await db.queryAll<{
    id: number;
    name: string;
    country: string;
    city: string;
    bio: string;
    interests: string;
    role: string;
    hasAvatar: number;
    smileVerified: number;
    creatorEnabled: number;
    escortEnabled: number;
    postCount: number | string;
  }>(
    `SELECT
      u.id,
      u.display_name AS name,
      u.country,
      COALESCE(NULLIF(p.city, ''), u.country) AS city,
      u.bio,
      u.interests,
      u.role,
      CASE WHEN u.avatar_key IS NOT NULL THEN 1 ELSE 0 END AS "hasAvatar",
      CASE WHEN p.verification_status = 'verified' THEN 1 ELSE 0 END AS "smileVerified",
      COALESCE(p.creator_enabled, 0) AS "creatorEnabled",
      COALESCE(p.escort_enabled, 0) AS "escortEnabled",
      (SELECT COUNT(*) FROM creator_content c WHERE c.creator_id = u.id AND c.published = 1) AS "postCount"
    FROM users u
    LEFT JOIN creator_profiles p ON p.user_id = u.id
    WHERE u.banned_at IS NULL
      AND u.age_confirmed = 1
      AND (
        (u.role = 'companion' AND u.membership_active = 1 AND u.membership_expires_at > CURRENT_TIMESTAMP)
        OR (p.creator_enabled = 1 AND EXISTS (SELECT 1 FROM creator_content c WHERE c.creator_id = u.id AND c.published = 1))
        OR (p.escort_enabled = 1 AND p.verification_status = 'verified')
      )
    ORDER BY u.created_at DESC, u.id DESC
    LIMIT ?`,
    [limit],
  );

  return rows.map((row) => {
    const isCreator = row.creatorEnabled === 1 && Number(row.postCount) > 0;
    const isEscort = row.escortEnabled === 1 && row.smileVerified === 1;
    const badge = isCreator ? "Creator" : isEscort ? "Verified" : "Companion";
    const href = isCreator
      ? `/creators/${row.id}`
      : isEscort
        ? `/escorts/${row.id}`
        : "/discover";
    return {
      id: row.id,
      name: row.name,
      country: row.country,
      city: row.city,
      bio: row.bio || `New member from ${row.city}.`,
      interests: row.interests
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
      hasAvatar: Boolean(row.hasAvatar),
      smileVerified: Boolean(row.smileVerified),
      badge,
      href,
    };
  });
}

export function getInitials(name: string) {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
