import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { removePrivateMedia } from "@/lib/private-media";
import { containsContactDetails } from "@/lib/safety";
import db from "@/lib/db";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to edit your post." }, { status: 401 });

  const { id } = await params;
  const contentId = Number(id);
  if (!Number.isSafeInteger(contentId) || contentId < 1) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }

  const existing = await db.queryOne<{
    id: number;
    creatorId: number;
    title: string;
    preview: string;
    priceKes: number;
    isViewOnce: number;
    published: number;
  }>(
    `SELECT id, creator_id AS "creatorId", title, preview, price_kes AS "priceKes",
            is_view_once AS "isViewOnce", published
     FROM creator_content WHERE id = ?`,
    [contentId],
  );

  if (!existing || existing.creatorId !== user.id) {
    return NextResponse.json({ error: "You can only edit your own posts." }, { status: 404 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid post update." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid post update." }, { status: 400 });
  }

  const title = typeof body.title === "string" ? body.title.trim() : existing.title;
  const preview = typeof body.preview === "string" ? body.preview.trim() : existing.preview;
  const priceKes = body.priceKes !== undefined ? Number(body.priceKes) : existing.priceKes;
  const isViewOnce = typeof body.isViewOnce === "boolean" ? Number(body.isViewOnce) : existing.isViewOnce;
  const published = typeof body.published === "boolean" ? Number(body.published) : existing.published;

  if (!title || title.length > 80) {
    return NextResponse.json({ error: "Title must be between 1 and 80 characters." }, { status: 400 });
  }
  if (preview.length > 240) {
    return NextResponse.json({ error: "Preview must be 240 characters or fewer." }, { status: 400 });
  }
  if (!Number.isSafeInteger(priceKes) || priceKes < 10 || priceKes > 100_000) {
    return NextResponse.json({ error: "Price must be a whole number between KES 10 and KES 100,000." }, { status: 400 });
  }
  const isRegisteredEscort = Boolean(
    await db.queryOne("SELECT 1 FROM creator_profiles WHERE user_id = ? AND escort_enabled = 1", [user.id]),
  );
  if (!isRegisteredEscort) {
    const blockedKind = containsContactDetails(title) ?? containsContactDetails(preview);
    if (blockedKind) {
      return NextResponse.json(
        { error: `${blockedKind} cannot be shared in posts unless also registered as an escort.` },
        { status: 400 },
      );
    }
  }

  await db.execute(
    `UPDATE creator_content
     SET title = ?, preview = ?, price_kes = ?, is_view_once = ?, published = ?
     WHERE id = ? AND creator_id = ?`,
    [title, preview, priceKes, isViewOnce, published, contentId, user.id],
  );

  return NextResponse.json({
    saved: true,
    post: {
      id: contentId,
      title,
      preview,
      priceKes,
      isViewOnce: Boolean(isViewOnce),
      published: Boolean(published),
    },
  });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to delete your post." }, { status: 401 });

  const { id } = await params;
  const contentId = Number(id);
  if (!Number.isSafeInteger(contentId) || contentId < 1) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }

  const existing = await db.queryOne<{ id: number; creatorId: number; storageKey: string }>(
    'SELECT id, creator_id AS "creatorId", storage_key AS "storageKey" FROM creator_content WHERE id = ?',
    [contentId],
  );

  if (!existing || existing.creatorId !== user.id) {
    return NextResponse.json({ error: "You can only delete your own posts." }, { status: 404 });
  }

  const unlockCountRow = await db.queryOne<{ count: number | string }>(
    "SELECT COUNT(*) AS count FROM content_unlocks WHERE content_id = ?",
    [contentId],
  );

  if (Number(unlockCountRow?.count ?? 0) > 0) {
    return NextResponse.json(
      {
        error:
          "This post has already been unlocked by a buyer, so it cannot be deleted. You can hide it instead.",
      },
      { status: 409 },
    );
  }

  const paymentRefRow = await db.queryOne<{ count: number | string }>(
    "SELECT COUNT(*) AS count FROM payments WHERE content_id = ?",
    [contentId],
  );

  if (Number(paymentRefRow?.count ?? 0) > 0) {
    return NextResponse.json(
      {
        error:
          "This post has payment records attached, so it cannot be deleted. You can hide it instead.",
      },
      { status: 409 },
    );
  }

  await db.execute("DELETE FROM creator_content WHERE id = ? AND creator_id = ?", [contentId, user.id]);

  try {
    await removePrivateMedia(existing.storageKey);
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) {
      console.error("Deleted creator media file cleanup failed.", error);
    }
  }

  return NextResponse.json({ deleted: true });
}
