import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { isAdminUser } from "@/lib/admin";
import { getCurrentUser } from "@/lib/auth";
import { getGuestToken } from "@/lib/guest";
import { encryptPrivateMedia } from "@/lib/intasend";
import { maximumUploadBytes, removePrivateMedia, savePrivateMedia } from "@/lib/private-media";
import { containsContactDetails } from "@/lib/safety";
import db from "@/lib/db";

export const runtime = "nodejs";

const maximumRequestBytes = maximumUploadBytes + 1024 * 1024;

function isSupportedMedia(type: string, bytes: Buffer) {
  if (type === "image/jpeg") {
    return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (type === "image/png") {
    return bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (type === "image/webp") {
    return bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  }
  if (type === "video/mp4") return bytes.toString("ascii", 4, 8) === "ftyp";
  if (type === "video/webm") return bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  return false;
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  const guestToken = user ? null : await getGuestToken();
  const params = new URL(request.url).searchParams;
  const mine = params.get("mine") === "1";
  const creatorIdParam = params.get("creatorId");
  const postIdParam = params.get("postId");
  const filterCreatorId = creatorIdParam !== null ? Number(creatorIdParam) : null;
  const filterPostId = postIdParam !== null ? Number(postIdParam) : null;

  if (filterCreatorId !== null && (!Number.isSafeInteger(filterCreatorId) || filterCreatorId < 1)) {
    return NextResponse.json({ error: "Invalid creator ID." }, { status: 400 });
  }
  if (filterPostId !== null && (!Number.isSafeInteger(filterPostId) || filterPostId < 1)) {
    return NextResponse.json({ error: "Invalid post ID." }, { status: 400 });
  }

  if (mine) {
    if (!user || !user.age_confirmed) {
      return NextResponse.json({ error: "Sign in with an adult account to manage your content." }, { status: 401 });
    }
    if (user.country !== "KE") {
      return NextResponse.json({ error: "Creator content is currently available in Kenya." }, { status: 403 });
    }
    const rows = await db.queryAll(
      `SELECT c.id, c.creator_id AS "creatorId", u.display_name AS "creatorName",
              c.title, c.preview, c.price_kes AS "priceKes", c.media_type AS "mediaType",
              c.is_view_once AS "isViewOnce", c.published AS published,
              c.created_at AS "createdAt",
              (SELECT COUNT(*) FROM content_unlocks x2 WHERE x2.content_id = c.id) +
              (SELECT COUNT(*) FROM guest_content_unlocks gx2 WHERE gx2.content_id = c.id) AS "unlockCount",
              1 AS "isOwner"
       FROM creator_content c
       JOIN users u ON u.id = c.creator_id
       WHERE c.creator_id = ?
       ORDER BY c.created_at DESC, c.id DESC`,
      [user.id],
    );
    return NextResponse.json({ content: rows });
  }

  const conditions = ["c.published = 1", "p.creator_enabled = 1", "u.age_confirmed = 1", "u.banned_at IS NULL"];
  const whereParams: unknown[] = [];
  if (filterCreatorId !== null) {
    conditions.push("c.creator_id = ?");
    whereParams.push(filterCreatorId);
  } else if (filterPostId !== null) {
    conditions.push("c.id = ?");
    whereParams.push(filterPostId);
  } else if (user) {
    conditions.push("c.creator_id != ?");
    whereParams.push(user.id);
  }

  if (user) {
    const rows = await db.queryAll(
      `SELECT c.id, c.creator_id AS "creatorId", u.display_name AS "creatorName",
              c.title, c.preview, c.price_kes AS "priceKes", c.media_type AS "mediaType",
              c.is_view_once AS "isViewOnce", c.published AS published,
              c.created_at AS "createdAt", x.id AS "unlockId", x.viewed_at AS "viewedAt",
              CASE WHEN c.creator_id = ? THEN 1 ELSE 0 END AS "isOwner"
       FROM creator_content c
       JOIN users u ON u.id = c.creator_id
       JOIN creator_profiles p ON p.user_id = c.creator_id
       LEFT JOIN content_unlocks x ON x.content_id = c.id AND x.viewer_id = ?
       WHERE ${conditions.join(" AND ")}
       ORDER BY c.created_at DESC, c.id DESC`,
      [user.id, user.id, ...whereParams],
    );
    return NextResponse.json({ content: rows });
  }

  if (guestToken) {
    const rows = await db.queryAll(
      `SELECT c.id, c.creator_id AS "creatorId", u.display_name AS "creatorName",
              c.title, c.preview, c.price_kes AS "priceKes", c.media_type AS "mediaType",
              c.is_view_once AS "isViewOnce", c.published AS published,
              c.created_at AS "createdAt", gx.id AS "unlockId", gx.viewed_at AS "viewedAt",
              0 AS "isOwner"
       FROM creator_content c
       JOIN users u ON u.id = c.creator_id
       JOIN creator_profiles p ON p.user_id = c.creator_id
       LEFT JOIN guest_content_unlocks gx ON gx.content_id = c.id AND gx.guest_token = ?
       WHERE ${conditions.join(" AND ")}
       ORDER BY c.created_at DESC, c.id DESC`,
      [guestToken, ...whereParams],
    );
    return NextResponse.json({ content: rows });
  }

  const rows = await db.queryAll(
    `SELECT c.id, c.creator_id AS "creatorId", u.display_name AS "creatorName",
            c.title, c.preview, c.price_kes AS "priceKes", c.media_type AS "mediaType",
            c.is_view_once AS "isViewOnce", c.published AS published,
            c.created_at AS "createdAt", NULL AS "unlockId", NULL AS "viewedAt",
            0 AS "isOwner"
     FROM creator_content c
     JOIN users u ON u.id = c.creator_id
     JOIN creator_profiles p ON p.user_id = c.creator_id
     WHERE ${conditions.join(" AND ")}
     ORDER BY c.created_at DESC, c.id DESC`,
    whereParams,
  );
  return NextResponse.json({ content: rows });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || !user.age_confirmed) {
    return NextResponse.json({ error: "Sign in with an adult account to publish content." }, { status: 401 });
  }
  if (isAdminUser(user)) {
    return NextResponse.json(
      { error: "Administrator accounts cannot publish creator content." },
      { status: 403 },
    );
  }
  if (user.country !== "KE") {
    return NextResponse.json({ error: "Creator content is currently available in Kenya." }, { status: 403 });
  }
  const profile = await db.queryOne<{
    creator_enabled: number;
    escort_enabled: number;
    creator_price_kes: number | null;
  }>(
    `SELECT creator_enabled, escort_enabled, creator_price_kes
     FROM creator_profiles WHERE user_id = ?`,
    [user.id],
  );
  if (!profile?.creator_enabled) {
    return NextResponse.json({ error: "Enable your creator profile first." }, { status: 403 });
  }
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > maximumRequestBytes) {
    return NextResponse.json({ error: "Media uploads must be 25 MB or smaller." }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Choose an image or video file to upload." }, { status: 400 });
  }
  const file = form.get("file");
  const title = typeof form.get("title") === "string" ? String(form.get("title")).trim() : "";
  const preview = typeof form.get("preview") === "string" ? String(form.get("preview")).trim() : "";
  const rawPrice = form.get("priceKes");
  const priceKes =
    typeof rawPrice === "string" && rawPrice.trim() !== ""
      ? Number(rawPrice)
      : profile.creator_price_kes;
  const isViewOnce = form.get("isViewOnce") === "0" ? 0 : 1;
  const published = form.get("published") === "0" ? 0 : 1;

  if (!(file instanceof File) || file.size < 1 || file.size > maximumUploadBytes) {
    return NextResponse.json({ error: "Choose an image or video up to 25 MB." }, { status: 400 });
  }
  if (!title || title.length > 80 || preview.length > 240) {
    return NextResponse.json({ error: "Add a title (up to 80 characters) and a short preview (up to 240)." }, { status: 400 });
  }
  if (!profile.escort_enabled) {
    const blockedKind = containsContactDetails(title) ?? containsContactDetails(preview);
    if (blockedKind) {
      return NextResponse.json(
        { error: `${blockedKind} cannot be shared in creator posts unless also registered as an escort.` },
        { status: 400 },
      );
    }
  }
  if (priceKes === null || !Number.isSafeInteger(priceKes) || priceKes < 10 || priceKes > 100_000) {
    return NextResponse.json({ error: "Set a price for this post between KES 10 and KES 100,000." }, { status: 400 });
  }
  const media = Buffer.from(await file.arrayBuffer());
  if (!isSupportedMedia(file.type, media)) {
    return NextResponse.json({ error: "Upload a valid JPEG, PNG, WebP, MP4, or WebM file." }, { status: 400 });
  }

  const storageKey = randomUUID();
  let encryptedMedia: Buffer;
  try {
    encryptedMedia = encryptPrivateMedia(media);
  } catch (error) {
    console.error("Creator media encryption is not configured.", error);
    return NextResponse.json({ error: "Secure media storage is incomplete. Please contact support." }, { status: 503 });
  }
  try {
    await savePrivateMedia(storageKey, encryptedMedia);
    const result = await db.execute(
      `INSERT INTO creator_content
       (creator_id, title, preview, price_kes, storage_key, media_type, is_view_once, published)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      [user.id, title, preview, priceKes, storageKey, file.type, isViewOnce, published],
    );
    return NextResponse.json({ id: Number(result.lastInsertRowid), published: Boolean(published) }, { status: 201 });
  } catch (error) {
    try {
      await removePrivateMedia(storageKey);
    } catch (cleanupError) {
      if (!(cleanupError instanceof Error && "code" in cleanupError && cleanupError.code === "ENOENT")) {
        console.error("Creator media cleanup failed.", cleanupError);
      }
    }
    console.error("Creator media could not be saved.", error);
    return NextResponse.json({ error: "Content could not be saved securely." }, { status: 500 });
  }
}
