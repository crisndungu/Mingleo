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

type RawCreatorRow = {
  id: number;
  name: string;
  country: string;
  city: string;
  bio: string;
  interests: string;
  postCount: number;
  startingPriceKes: number;
  latestPostAt: string;
  latestTitle: string;
  hasAvatar: number;
};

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
    postCount: row.postCount,
    startingPriceKes: row.startingPriceKes,
    latestPostAt: row.latestPostAt,
    latestTitle: row.latestTitle,
    hasAvatar: Boolean(row.hasAvatar),
  };
}

export function getDiscoverableCreators(limit?: number): DiscoverableCreator[] {
  const safeLimit = limit && Number.isSafeInteger(limit) && limit > 0 ? limit : null;
  const sql = `
    SELECT
      u.id,
      u.display_name AS name,
      u.country,
      p.city,
      u.bio,
      u.interests,
      CASE WHEN u.avatar_key IS NOT NULL THEN 1 ELSE 0 END AS hasAvatar,
      COUNT(c.id) AS postCount,
      MIN(c.price_kes) AS startingPriceKes,
      MAX(c.created_at) AS latestPostAt,
      (
        SELECT c2.title
        FROM creator_content c2
        WHERE c2.creator_id = u.id AND c2.published = 1
        ORDER BY c2.created_at DESC, c2.id DESC
        LIMIT 1
      ) AS latestTitle
    FROM creator_profiles p
    JOIN users u ON u.id = p.user_id
    JOIN creator_content c ON c.creator_id = u.id AND c.published = 1
    WHERE p.creator_enabled = 1
      AND u.age_confirmed = 1
    GROUP BY u.id, u.display_name, u.country, p.city, u.bio, u.interests, u.avatar_key
    ORDER BY latestPostAt DESC, u.id DESC
    ${safeLimit ? "LIMIT ?" : ""}
  `;
  const rows = (safeLimit ? db.prepare(sql).all(safeLimit) : db.prepare(sql).all()) as RawCreatorRow[];
  return rows.map(mapCreatorRow);
}

export function getDiscoverableCreatorById(creatorId: number): {
  creator: DiscoverableCreator;
  posts: DiscoverablePost[];
} | null {
  if (!Number.isSafeInteger(creatorId) || creatorId < 1) return null;

  const row = db
    .prepare(
      `SELECT
        u.id,
        u.display_name AS name,
        u.country,
        p.city,
        u.bio,
        u.interests,
        CASE WHEN u.avatar_key IS NOT NULL THEN 1 ELSE 0 END AS hasAvatar,
        COUNT(c.id) AS postCount,
        MIN(c.price_kes) AS startingPriceKes,
        MAX(c.created_at) AS latestPostAt,
        (
          SELECT c2.title
          FROM creator_content c2
          WHERE c2.creator_id = u.id AND c2.published = 1
          ORDER BY c2.created_at DESC, c2.id DESC
          LIMIT 1
        ) AS latestTitle
      FROM creator_profiles p
      JOIN users u ON u.id = p.user_id
      JOIN creator_content c ON c.creator_id = u.id AND c.published = 1
      WHERE u.id = ?
        AND p.creator_enabled = 1
        AND u.age_confirmed = 1
      GROUP BY u.id, u.display_name, u.country, p.city, u.bio, u.interests, u.avatar_key`,
    )
    .get(creatorId) as RawCreatorRow | undefined;

  if (!row) return null;

  const rawPosts = db
    .prepare(
      `SELECT id, title, preview, price_kes AS priceKes, media_type AS mediaType,
              is_view_once AS isViewOnce, created_at AS createdAt
       FROM creator_content
       WHERE creator_id = ? AND published = 1
       ORDER BY created_at DESC, id DESC`,
    )
    .all(creatorId) as {
    id: number;
    title: string;
    preview: string;
    priceKes: number;
    mediaType: string;
    isViewOnce: number;
    createdAt: string;
  }[];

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
      createdAt: post.createdAt,
    })),
  };
}

export function getInitials(name: string) {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
