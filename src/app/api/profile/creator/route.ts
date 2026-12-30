import { NextResponse } from "next/server";
import { isAdminUser } from "@/lib/admin";
import { getCurrentUser } from "@/lib/auth";
import { encryptPrivateText } from "@/lib/intasend";
import { getSmileIdConfiguration } from "@/lib/smile-id";
import db from "@/lib/db";

export const runtime = "nodejs";

type CreatorProfile = {
  creator_enabled: number;
  escort_enabled: number;
  city: string;
  creator_price_kes: number | null;
  verification_status: string;
  verification_job_id: string | null;
  escort_payment_reference: string | null;
  escort_contact_ciphertext: string | null;
  profile_photo_key: string | null;
};

async function getProfile(userId: number) {
  return db.queryOne<CreatorProfile>(
    `SELECT creator_enabled, escort_enabled, city, creator_price_kes,
            verification_status, verification_job_id, escort_payment_reference,
            escort_contact_ciphertext, profile_photo_key
     FROM creator_profiles WHERE user_id = ?`,
    [userId],
  );
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to manage your profile." }, { status: 401 });
  const profile = await getProfile(user.id);
  const paid = profile?.escort_payment_reference
    ? Boolean(
        await db.queryOne(
          "SELECT 1 FROM payments WHERE reference = ? AND status = 'success'",
          [profile.escort_payment_reference],
        ),
      )
    : false;
  const smileId = getSmileIdConfiguration();
  return NextResponse.json({
    profile: profile
      ? {
          creatorEnabled: Boolean(profile.creator_enabled),
          escortEnabled: Boolean(profile.escort_enabled),
          city: profile.city,
          creatorPriceKes: profile.creator_price_kes,
          verificationStatus: profile.verification_status,
          verificationInProgress: Boolean(profile.verification_job_id),
          escortFeePaid: paid,
          hasPrivateContact: Boolean(profile.escort_contact_ciphertext),
          hasProfilePhoto: Boolean(profile.profile_photo_key),
        }
      : null,
    verificationAvailable: Boolean(smileId),
    privacyNoticeUrl: smileId?.privacyNoticeUrl ?? null,
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to manage your profile." }, { status: 401 });
  if (isAdminUser(user)) {
    return NextResponse.json(
      { error: "Administrator accounts do not create creator or escort profiles." },
      { status: 403 },
    );
  }
  if (!user.age_confirmed) {
    return NextResponse.json({ error: "Adult confirmation is required for creator profiles." }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid profile settings." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid profile settings." }, { status: 400 });
  }

  const creatorEnabled = body.creatorEnabled === true;
  const escortEnabled = body.escortEnabled === true;
  if ((creatorEnabled || escortEnabled) && user.country !== "KE") {
    return NextResponse.json({ error: "Creator and escort profiles are currently available in Kenya." }, { status: 403 });
  }
  const city = typeof body.city === "string" ? body.city.trim().slice(0, 60) : "";
  const contact = typeof body.escortContact === "string" ? body.escortContact.trim() : "";
  const rawPrice = body.creatorPriceKes;
  const hasPrice = rawPrice !== undefined && rawPrice !== null && String(rawPrice).trim() !== "";
  const price = hasPrice ? Number(rawPrice) : null;
  if (!creatorEnabled && !escortEnabled) {
    return NextResponse.json({ error: "Choose creator, escort, or both profile options." }, { status: 400 });
  }
  if ((creatorEnabled || escortEnabled) && !city) {
    return NextResponse.json({ error: "Add the city for your public profile." }, { status: 400 });
  }
  if (creatorEnabled && price !== null && (!Number.isSafeInteger(price) || price < 10 || price > 100_000)) {
    return NextResponse.json({ error: "Set a default post price between KES 10 and KES 100,000, or leave it blank." }, { status: 400 });
  }
  const existing = await getProfile(user.id);
  if (
    escortEnabled &&
    (user.country !== "KE" ||
      (!contact && !existing?.escort_contact_ciphertext) ||
      (contact && (contact.length < 7 || contact.length > 40)))
  ) {
    return NextResponse.json({ error: "Kenyan escort profiles need a valid private contact number." }, { status: 400 });
  }

  let contactCiphertext: string | null = escortEnabled ? existing?.escort_contact_ciphertext ?? null : null;
  if (escortEnabled && contact) {
    try {
      contactCiphertext = encryptPrivateText(contact);
    } catch (error) {
      console.error("Private profile encryption is not configured.", error);
      return NextResponse.json({ error: "Secure profile setup is incomplete. Please contact support." }, { status: 503 });
    }
  }
  const preserveVerification = escortEnabled && existing?.escort_enabled;
  await db.execute(
    `INSERT INTO creator_profiles
     (user_id, creator_enabled, escort_enabled, city, creator_price_kes,
      escort_contact_ciphertext, verification_status, verification_reference, escort_payment_reference)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       creator_enabled = excluded.creator_enabled,
       escort_enabled = excluded.escort_enabled,
       city = excluded.city,
       creator_price_kes = excluded.creator_price_kes,
       escort_contact_ciphertext = excluded.escort_contact_ciphertext,
       verification_status = ?,
       verification_reference = CASE WHEN ? = 1 THEN creator_profiles.verification_reference ELSE NULL END,
       verification_job_id = CASE WHEN ? = 1 THEN creator_profiles.verification_job_id ELSE NULL END,
       escort_payment_reference = creator_profiles.escort_payment_reference`,
    [
      user.id,
      Number(creatorEnabled),
      Number(escortEnabled),
      city,
      creatorEnabled ? price : null,
      contactCiphertext,
      escortEnabled && existing?.escort_payment_reference ? existing.verification_status : "not_started",
      escortEnabled ? existing?.escort_payment_reference ?? null : null,
      preserveVerification ? existing?.verification_status ?? "not_started" : "not_started",
      Number(preserveVerification),
      Number(preserveVerification),
    ],
  );
  return NextResponse.json({ saved: true });
}
