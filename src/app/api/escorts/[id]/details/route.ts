import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { decryptPrivateText } from "@/lib/intasend";
import db from "@/lib/db";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user || !user.age_confirmed) {
    return NextResponse.json({ error: "Sign in with an adult account to access details." }, { status: 401 });
  }
  if (user.country !== "KE") {
    return NextResponse.json({ error: "This profile is not available in your country." }, { status: 403 });
  }
  const { id } = await params;
  const escortId = Number(id);
  if (!Number.isSafeInteger(escortId) || escortId < 1 || escortId === user.id) {
    return NextResponse.json({ error: "This profile is not available." }, { status: 404 });
  }
  const escort = await db.queryOne<{ escort_contact_ciphertext: string | null }>(
    `SELECT p.escort_contact_ciphertext
     FROM creator_profiles p
     JOIN users u ON u.id = p.user_id
     JOIN payments fee ON fee.reference = p.escort_payment_reference AND fee.status = 'success'
     WHERE p.user_id = ? AND p.escort_enabled = 1
       AND p.verification_status = 'verified' AND p.profile_photo_key IS NOT NULL
       AND u.age_confirmed = 1 AND u.banned_at IS NULL`,
    [escortId],
  );
  if (!escort?.escort_contact_ciphertext) {
    return NextResponse.json({ error: "This verified profile is not available." }, { status: 404 });
  }
  const unlock = await db.queryOne(
    "SELECT 1 FROM escort_unlocks WHERE escort_id = ? AND viewer_id = ?",
    [escortId, user.id],
  );
  if (!unlock) {
    return NextResponse.json({ error: "Pay KES 300 to reveal this profile’s private details." }, { status: 402 });
  }
  try {
    const contact = decryptPrivateText(escort.escort_contact_ciphertext);
    return NextResponse.json(
      { contact },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } },
    );
  } catch (error) {
    console.error("Escort contact could not be decrypted.", error);
    return NextResponse.json({ error: "Private details could not be loaded." }, { status: 503 });
  }
}
