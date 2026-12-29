import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { decryptPrivateMedia } from "@/lib/intasend";
import { readPrivateMedia } from "@/lib/private-media";
import db from "@/lib/db";

export const runtime = "nodejs";

const supportedTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "video/webm",
]);

function mediaResponse(media: Buffer, mediaType: string) {
  const responseBody = new ArrayBuffer(media.length);
  new Uint8Array(responseBody).set(media);
  return new Response(responseBody, {
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
      "Content-Type": mediaType,
      "Content-Length": String(media.length),
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Content-Disposition": "inline",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user || !user.age_confirmed) {
    return NextResponse.json({ error: "Sign in with an adult account to view content." }, { status: 401 });
  }
  const { id } = await params;
  const contentId = Number(id);
  if (!Number.isSafeInteger(contentId) || contentId < 1) {
    return NextResponse.json({ error: "Content is not available." }, { status: 404 });
  }

  // Allow the creator who owns this post to preview it safely without consuming an unlock.
  const owned = db
    .prepare(
      `SELECT storage_key AS storageKey, media_type AS mediaType
       FROM creator_content
       WHERE id = ? AND creator_id = ?`,
    )
    .get(contentId, user.id) as { storageKey: string; mediaType: string } | undefined;

  if (owned) {
    if (!supportedTypes.has(owned.mediaType)) {
      return NextResponse.json({ error: "This media type is not supported." }, { status: 415 });
    }
    try {
      const media = decryptPrivateMedia(await readPrivateMedia(owned.storageKey));
      return mediaResponse(media, owned.mediaType);
    } catch (error) {
      console.error("Owner creator media preview could not be read.", error);
      return NextResponse.json({ error: "Your post preview could not be loaded." }, { status: 503 });
    }
  }

  const unlock = db
    .prepare(
      `SELECT x.id AS unlockId, x.viewed_at AS viewedAt, c.storage_key AS storageKey,
              c.media_type AS mediaType, c.is_view_once AS isViewOnce
       FROM content_unlocks x
       JOIN creator_content c ON c.id = x.content_id
       WHERE x.content_id = ? AND x.viewer_id = ? AND c.published = 1`,
    )
    .get(contentId, user.id) as
    | {
        unlockId: number;
        viewedAt: string | null;
        storageKey: string;
        mediaType: string;
        isViewOnce: number;
      }
    | undefined;

  if (!unlock) return NextResponse.json({ error: "Unlock this content before viewing." }, { status: 403 });
  if (unlock.isViewOnce && unlock.viewedAt) {
    return NextResponse.json({ error: "This content has already been viewed." }, { status: 410 });
  }
  if (!supportedTypes.has(unlock.mediaType)) {
    return NextResponse.json({ error: "This media type is not supported." }, { status: 415 });
  }

  let media: Buffer;
  try {
    media = decryptPrivateMedia(await readPrivateMedia(unlock.storageKey));
  } catch (error) {
    console.error("Unlocked creator media could not be read.", error);
    return NextResponse.json({ error: "The unlocked content could not be loaded." }, { status: 503 });
  }

  if (unlock.isViewOnce) {
    const markViewed = db
      .prepare("UPDATE content_unlocks SET viewed_at = CURRENT_TIMESTAMP WHERE id = ? AND viewed_at IS NULL")
      .run(unlock.unlockId);
    if (markViewed.changes !== 1) {
      return NextResponse.json({ error: "This content has already been viewed." }, { status: 410 });
    }
  }

  return mediaResponse(media, unlock.mediaType);
}
