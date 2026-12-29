import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { decryptPrivateMedia } from "@/lib/intasend";
import { readPrivateMedia } from "@/lib/private-media";
import db from "@/lib/db";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user || !user.age_confirmed || user.country !== "KE") {
    return NextResponse.json({ error: "An adult account in Kenya is required." }, { status: 403 });
  }
  const { id } = await params;
  const escortId = Number(id);
  if (!Number.isSafeInteger(escortId) || escortId < 1) {
    return NextResponse.json({ error: "This profile photo is not available." }, { status: 404 });
  }
  const profile = db.prepare(
    `SELECT p.profile_photo_key AS photoKey
     FROM creator_profiles p
     JOIN users u ON u.id = p.user_id
     JOIN payments fee ON fee.reference = p.escort_payment_reference AND fee.status = 'success'
     WHERE p.user_id = ? AND p.escort_enabled = 1
       AND p.verification_status = 'verified' AND u.age_confirmed = 1 AND u.banned_at IS NULL`,
  ).get(escortId) as { photoKey: string | null } | undefined;
  if (!profile?.photoKey) {
    return NextResponse.json({ error: "This verified profile photo is not available." }, { status: 404 });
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
    console.error("Escort profile photo could not be loaded.", error);
    return NextResponse.json({ error: "The profile photo could not be loaded." }, { status: 503 });
  }
}
