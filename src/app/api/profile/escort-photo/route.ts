import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { decryptPrivateMedia, encryptPrivateMedia } from "@/lib/intasend";
import { readPrivateMedia, removePrivateMedia, savePrivateMedia } from "@/lib/private-media";
import db from "@/lib/db";

export const runtime = "nodejs";

const maximumPhotoBytes = 5 * 1024 * 1024;
const maximumRequestBytes = maximumPhotoBytes + 1024 * 1024;

export async function GET() {
  const user = await getCurrentUser();
  if (!user || !user.age_confirmed || user.country !== "KE") {
    return NextResponse.json({ error: "An adult account in Kenya is required." }, { status: 403 });
  }
  const profile = await db.queryOne<{ photoKey: string | null }>(
    'SELECT profile_photo_key AS "photoKey" FROM creator_profiles WHERE user_id = ?',
    [user.id],
  );

  if (!profile?.photoKey) {
    return NextResponse.json({ error: "No escort portrait uploaded yet." }, { status: 404 });
  }

  try {
    const photo = decryptPrivateMedia(await readPrivateMedia(profile.photoKey));
    const responseBody = new ArrayBuffer(photo.length);
    new Uint8Array(responseBody).set(photo);
    return new Response(responseBody, {
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
        "Content-Type": "image/jpeg",
        "Content-Length": String(photo.length),
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Owner escort photo could not be loaded.", error);
    return NextResponse.json({ error: "Your escort portrait could not be loaded." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || !user.age_confirmed || user.country !== "KE") {
    return NextResponse.json({ error: "An adult account in Kenya is required." }, { status: 403 });
  }
  const profile = await db.queryOne<{ escort_enabled: number; profilePhotoKey: string | null }>(
    'SELECT escort_enabled, profile_photo_key AS "profilePhotoKey" FROM creator_profiles WHERE user_id = ?',
    [user.id],
  );
  if (!profile?.escort_enabled) {
    return NextResponse.json({ error: "Enable your escort profile before adding a verification photo." }, { status: 403 });
  }
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > maximumRequestBytes) {
    return NextResponse.json({ error: "Profile photos must be 5 MB or smaller." }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Choose a JPEG profile photo." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.type !== "image/jpeg" || file.size < 4 || file.size > maximumPhotoBytes) {
    return NextResponse.json({ error: "Choose a JPEG portrait photo up to 5 MB." }, { status: 400 });
  }
  const photo = Buffer.from(await file.arrayBuffer());
  if (photo[0] !== 0xff || photo[1] !== 0xd8 || photo[2] !== 0xff) {
    return NextResponse.json({ error: "The selected file is not a valid JPEG image." }, { status: 400 });
  }

  let encryptedPhoto: Buffer;
  try {
    encryptedPhoto = encryptPrivateMedia(photo);
  } catch (error) {
    console.error("Escort profile photo encryption is not configured.", error);
    return NextResponse.json({ error: "Secure photo storage is not configured." }, { status: 503 });
  }

  const photoKey = randomUUID();
  try {
    await savePrivateMedia(photoKey, encryptedPhoto);
    const updated = await db.execute(
      `UPDATE creator_profiles
       SET profile_photo_key = ?, verification_status = 'pending',
           verification_reference = NULL, verification_job_id = NULL
       WHERE user_id = ? AND escort_enabled = 1`,
      [photoKey, user.id],
    );
    if (updated.changes !== 1) throw new Error("Escort profile changed while saving its photo.");
  } catch (error) {
    try {
      await removePrivateMedia(photoKey);
    } catch (cleanupError) {
      if (!(cleanupError instanceof Error && "code" in cleanupError && cleanupError.code === "ENOENT")) {
        console.error("Escort photo cleanup failed.", cleanupError);
      }
    }
    console.error("Escort profile photo could not be saved.", error);
    return NextResponse.json({ error: "The profile photo could not be saved securely." }, { status: 500 });
  }

  if (profile.profilePhotoKey) {
    try {
      await removePrivateMedia(profile.profilePhotoKey);
    } catch (error) {
      console.error("Previous escort profile photo could not be removed.", error);
    }
  }
  return NextResponse.json({ saved: true, message: "Your profile photo is stored encrypted." });
}

export async function DELETE() {
  const user = await getCurrentUser();
  if (!user || !user.age_confirmed || user.country !== "KE") {
    return NextResponse.json({ error: "An adult account in Kenya is required." }, { status: 403 });
  }
  const profile = await db.queryOne<{ profilePhotoKey: string | null }>(
    'SELECT profile_photo_key AS "profilePhotoKey" FROM creator_profiles WHERE user_id = ?',
    [user.id],
  );

  if (!profile?.profilePhotoKey) {
    return NextResponse.json({ deleted: true });
  }

  await db.execute(
    `UPDATE creator_profiles
     SET profile_photo_key = NULL,
         verification_status = 'not_started',
         verification_reference = NULL,
         verification_job_id = NULL
     WHERE user_id = ?`,
    [user.id],
  );

  try {
    await removePrivateMedia(profile.profilePhotoKey);
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) {
      console.error("Escort profile photo deletion cleanup failed.", error);
    }
  }

  return NextResponse.json({ deleted: true, message: "Escort portrait deleted. Your listing is hidden until you upload and verify a new portrait." });
}
