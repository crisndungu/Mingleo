import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getSmileIdConfiguration } from "@/lib/smile-id";
import db from "@/lib/db";

export const runtime = "nodejs";

export async function POST() {
  const user = await getCurrentUser();
  if (!user || !user.age_confirmed || user.country !== "KE") {
    return NextResponse.json({ error: "An adult account in Kenya is required." }, { status: 403 });
  }
  const config = getSmileIdConfiguration();
  if (!config) {
    return NextResponse.json({ error: "Smile ID verification is not configured for this environment." }, { status: 503 });
  }
  const profile = db.prepare(
    `SELECT p.escort_enabled, p.verification_status, p.verification_reference,
            p.verification_job_id, p.profile_photo_key, p.escort_payment_reference
     FROM creator_profiles p WHERE p.user_id = ?`,
  ).get(user.id) as
    | {
        escort_enabled: number;
        verification_status: string;
        verification_reference: string | null;
        verification_job_id: string | null;
        profile_photo_key: string | null;
        escort_payment_reference: string | null;
      }
    | undefined;
  if (!profile?.escort_enabled || !profile.escort_payment_reference) {
    return NextResponse.json({ error: "Enable your escort profile and pay its signup fee first." }, { status: 403 });
  }
  const feePaid = db.prepare(
    "SELECT 1 FROM payments WHERE reference = ? AND status = 'success'",
  ).get(profile.escort_payment_reference);
  if (!feePaid || !profile.profile_photo_key) {
    return NextResponse.json({ error: "Upload your profile photo after the escort signup fee is confirmed." }, { status: 400 });
  }
  if (profile.verification_status === "verified") {
    return NextResponse.json({ error: "Your escort profile is already verified." }, { status: 409 });
  }
  if (profile.verification_status === "pending" && profile.verification_job_id) {
    return NextResponse.json({ error: "Your current Smile ID verification is still being reviewed." }, { status: 409 });
  }
  const reference = randomUUID();
  db.prepare(
    `UPDATE creator_profiles
     SET verification_status = 'pending', verification_reference = ?, verification_job_id = NULL
     WHERE user_id = ? AND escort_enabled = 1`,
  ).run(reference, user.id);
  return NextResponse.json({ reference });
}
