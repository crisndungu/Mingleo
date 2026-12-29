import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import db from "@/lib/db";

export const runtime = "nodejs";

export async function POST() {
  const user = await getCurrentUser();
  if (!user || !user.age_confirmed || user.country !== "KE") {
    return NextResponse.json({ error: "An adult account in Kenya is required." }, { status: 403 });
  }

  const profile = db
    .prepare(
      `SELECT p.escort_enabled AS escortEnabled,
              p.profile_photo_key AS profilePhotoKey,
              p.escort_payment_reference AS paymentRef
       FROM creator_profiles p
       WHERE p.user_id = ?`,
    )
    .get(user.id) as
    | { escortEnabled: number; profilePhotoKey: string | null; paymentRef: string | null }
    | undefined;

  if (!profile?.escortEnabled) {
    return NextResponse.json({ error: "Enable your escort profile first." }, { status: 400 });
  }
  if (!profile.paymentRef) {
    return NextResponse.json({ error: "Complete the escort signup payment first." }, { status: 402 });
  }
  const paid = db
    .prepare("SELECT 1 FROM payments WHERE reference = ? AND status = 'success'")
    .get(profile.paymentRef);
  if (!paid) {
    return NextResponse.json({ error: "Complete the escort signup payment first." }, { status: 402 });
  }
  if (!profile.profilePhotoKey) {
    return NextResponse.json({ error: "Upload a profile portrait before submitting for verification." }, { status: 400 });
  }

  db.prepare(
    `UPDATE creator_profiles
     SET verification_status = 'pending', verification_job_id = NULL
     WHERE user_id = ?`,
  ).run(user.id);

  return NextResponse.json({
    submitted: true,
    verificationStatus: "pending",
    message: "Your portrait has been submitted for admin verification.",
  });
}
