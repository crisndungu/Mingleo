import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isAdminUser } from "@/lib/admin";
import { decryptPrivateMedia } from "@/lib/intasend";
import { readPrivateMedia } from "@/lib/private-media";
import db from "@/lib/db";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const admin = await getCurrentUser();
  if (!isAdminUser(admin)) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const { id } = await params;
  const targetId = Number(id);
  if (!Number.isSafeInteger(targetId) || targetId < 1) {
    return NextResponse.json({ error: "Invalid user ID." }, { status: 400 });
  }

  const row = db
    .prepare("SELECT profile_photo_key AS photoKey FROM creator_profiles WHERE user_id = ?")
    .get(targetId) as { photoKey: string | null } | undefined;

  if (!row?.photoKey) {
    return NextResponse.json({ error: "No verification portrait uploaded." }, { status: 404 });
  }

  try {
    const bytes = decryptPrivateMedia(await readPrivateMedia(row.photoKey));
    const body = new ArrayBuffer(bytes.length);
    new Uint8Array(body).set(bytes);
    return new Response(body, {
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(bytes.length),
        "Cache-Control": "private, no-store, max-age=0",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Verification portrait could not be loaded." }, { status: 503 });
  }
}
