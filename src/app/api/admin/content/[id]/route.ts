import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isAdminUser } from "@/lib/admin";
import { decryptPrivateMedia } from "@/lib/intasend";
import { readPrivateMedia, removePrivateMedia } from "@/lib/private-media";
import db from "@/lib/db";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!isAdminUser(user)) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const { id } = await context.params;
  const contentId = Number(id);
  if (!Number.isSafeInteger(contentId) || contentId < 1) {
    return NextResponse.json({ error: "Invalid content ID." }, { status: 400 });
  }

  const row = await db.queryOne<{ storageKey: string; mediaType: string }>(
    'SELECT storage_key AS "storageKey", media_type AS "mediaType" FROM creator_content WHERE id = ?',
    [contentId],
  );
  if (!row) {
    return NextResponse.json({ error: "Content not found." }, { status: 404 });
  }

  try {
    const bytes = decryptPrivateMedia(await readPrivateMedia(row.storageKey));
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": row.mediaType,
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Media file is missing or encrypted with a different key." },
      { status: 404 },
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!isAdminUser(user)) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const { id } = await context.params;
  const contentId = Number(id);
  if (!Number.isSafeInteger(contentId) || contentId < 1) {
    return NextResponse.json({ error: "Invalid content ID." }, { status: 400 });
  }

  const row = await db.queryOne<{ storageKey: string }>(
    'SELECT storage_key AS "storageKey" FROM creator_content WHERE id = ?',
    [contentId],
  );
  if (!row) {
    return NextResponse.json({ error: "Content not found." }, { status: 404 });
  }

  await db.execute(
    "DELETE FROM creator_earnings WHERE content_unlock_id IN (SELECT id FROM content_unlocks WHERE content_id = ?)",
    [contentId],
  );
  await db.execute("DELETE FROM content_unlocks WHERE content_id = ?", [contentId]);
  await db.execute("DELETE FROM guest_content_unlocks WHERE content_id = ?", [contentId]);
  await db.execute("DELETE FROM creator_content WHERE id = ?", [contentId]);
  await removePrivateMedia(row.storageKey);

  return NextResponse.json({ deleted: true });
}
