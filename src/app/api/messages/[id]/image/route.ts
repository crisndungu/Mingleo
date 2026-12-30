import { NextResponse } from "next/server";
import { isAdminUser } from "@/lib/admin";
import { getCurrentUser } from "@/lib/auth";
import { decryptPrivateMedia } from "@/lib/intasend";
import { readPrivateMedia } from "@/lib/private-media";
import db from "@/lib/db";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to view chat images." }, { status: 401 });
  }

  const { id } = await context.params;
  const messageId = Number(id);
  if (!Number.isSafeInteger(messageId) || messageId < 1) {
    return NextResponse.json({ error: "Invalid image reference." }, { status: 400 });
  }

  const row = await db.queryOne<{
    imageKey: string | null;
    imageMime: string | null;
    memberId: number;
    companionId: number;
  }>(
    `SELECT m.image_key AS "imageKey", m.image_mime AS "imageMime",
            c.member_id AS "memberId", c.companion_id AS "companionId"
     FROM messages m
     JOIN conversations c ON c.id = m.conversation_id
     WHERE m.id = ?`,
    [messageId],
  );

  if (!row || !row.imageKey) {
    return NextResponse.json({ error: "Image not found." }, { status: 404 });
  }
  if (user.id !== row.memberId && user.id !== row.companionId && !isAdminUser(user)) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  try {
    const bytes = decryptPrivateMedia(await readPrivateMedia(row.imageKey));
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": row.imageMime ?? "image/jpeg",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ error: "Image could not be loaded." }, { status: 404 });
  }
}
