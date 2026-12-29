import { NextResponse } from "next/server";
import { readAvatar } from "@/lib/private-media";
import db from "@/lib/db";

export const runtime = "nodejs";

function contentTypeFor(avatarKey: string) {
  if (avatarKey.endsWith(".png")) return "image/png";
  if (avatarKey.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const userId = Number(id);
  if (!Number.isSafeInteger(userId) || userId < 1) {
    return NextResponse.json({ error: "Profile photo not found." }, { status: 404 });
  }

  const row = await db.queryOne<{ avatarKey: string | null }>(
    'SELECT avatar_key AS "avatarKey" FROM users WHERE id = ?',
    [userId],
  );

  if (!row?.avatarKey) {
    return NextResponse.json({ error: "Profile photo not found." }, { status: 404 });
  }

  try {
    const bytes = await readAvatar(row.avatarKey);
    const body = new ArrayBuffer(bytes.length);
    new Uint8Array(body).set(bytes);
    return new Response(body, {
      headers: {
        "Content-Type": contentTypeFor(row.avatarKey),
        "Content-Length": String(bytes.length),
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Profile photo not available." }, { status: 404 });
  }
}
