import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { encryptPrivateMedia } from "@/lib/intasend";
import { maximumUploadBytes, removePrivateMedia, savePrivateMedia } from "@/lib/private-media";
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
  const mine = new URL(request.url).searchParams.get("mine") === "1";
  if (!user || !user.age_confirmed) {
    return NextResponse.json({ error: "Sign in with an adult account to browse creator content." }, { status: 401 });
  }
  if (user.country !== "KE") {
    return NextResponse.json({ error: "Creator content is currently available in Kenya." }, { status: 403 });
  }
  const rows = db.prepare(
    `SELECT c.id, c.creator_id AS creatorId, u.display_name AS creatorName,
            c.title, c.preview, c.price_kes AS priceKes, c.media_type AS mediaType,
            c.created_at AS createdAt, x.id AS unlockId, x.viewed_at AS viewedAt
     FROM creator_content c
     JOIN users u ON u.id = c.creator_id
     JOIN creator_profiles p ON p.user_id = c.creator_id
     LEFT JOIN content_unlocks x ON x.content_id = c.id AND x.viewer_id = ?
     WHERE c.published = 1 AND p.creator_enabled = 1
       AND u.age_confirmed = 1
       AND ((? = 0 AND c.creator_id != ?) OR (? = 1 AND c.creator_id = ?))
     ORDER BY c.created_at DESC`,
  ).all(user.id, Number(mine), user.id, Number(mine), user.id);
  return NextResponse.json({ content: rows });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || !user.age_confirmed) {
    return NextResponse.json({ error: "Sign in with an adult account to publish content." }, { status: 401 });
  }
  if (user.country !== "KE") {
    return NextResponse.json({ error: "Creator content is currently available in Kenya." }, { status: 403 });
  }
  const profile = db.prepare(
    `SELECT creator_enabled, creator_price_kes
     FROM creator_profiles WHERE user_id = ?`,
  ).get(user.id) as { creator_enabled: number; creator_price_kes: number | null } | undefined;
  if (!profile?.creator_enabled || !profile.creator_price_kes) {
    return NextResponse.json({ error: "Enable your creator profile and set a KES price first." }, { status: 403 });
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
  if (!(file instanceof File) || file.size < 1 || file.size > maximumUploadBytes) {
    return NextResponse.json({ error: "Choose an image or video up to 25 MB." }, { status: 400 });
  }
  if (!title || title.length > 80 || preview.length > 240) {
    return NextResponse.json({ error: "Add a title (up to 80 characters) and a short preview (up to 240)." }, { status: 400 });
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
    const result = db.prepare(
      `INSERT INTO creator_content
       (creator_id, title, preview, price_kes, storage_key, media_type, is_view_once, published)
       VALUES (?, ?, ?, ?, ?, ?, 1, 1)`,
    ).run(user.id, title, preview, profile.creator_price_kes, storageKey, file.type);
    return NextResponse.json({ id: Number(result.lastInsertRowid), published: true }, { status: 201 });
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
