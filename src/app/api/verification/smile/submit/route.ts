import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { decryptPrivateMedia } from "@/lib/intasend";
import { readPrivateMedia } from "@/lib/private-media";
import { createSmileIdToken, getSmileIdConfiguration } from "@/lib/smile-id";
import db from "@/lib/db";

export const runtime = "nodejs";

const maximumRequestBytes = 16 * 1024 * 1024;
const maximumCaptureImageBytes = 2 * 1024 * 1024;

function isJpeg(bytes: Buffer) {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

function toArrayBuffer(bytes: Buffer) {
  const buffer = new ArrayBuffer(bytes.length);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || !user.age_confirmed || user.country !== "KE") {
    return NextResponse.json({ error: "An adult account in Kenya is required." }, { status: 403 });
  }
  const config = getSmileIdConfiguration();
  if (!config) {
    return NextResponse.json({ error: "Smile ID verification is not configured for this environment." }, { status: 503 });
  }
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > maximumRequestBytes) {
    return NextResponse.json({ error: "The camera capture is too large. Please try again." }, { status: 413 });
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "The camera capture could not be read. Please try again." }, { status: 400 });
  }
  const reference = form.get("reference");
  const consent = form.get("consent");
  const givenNames = typeof form.get("givenNames") === "string" ? String(form.get("givenNames")).trim() : "";
  const lastName = typeof form.get("lastName") === "string" ? String(form.get("lastName")).trim() : "";
  const selfieFile = form.get("selfie");
  const livenessFiles = form.getAll("liveness");
  if (
    typeof reference !== "string" ||
    consent !== "true" ||
    givenNames.length < 1 ||
    givenNames.length > 100 ||
    lastName.length < 1 ||
    lastName.length > 100 ||
    !(selfieFile instanceof File) ||
    selfieFile.type !== "image/jpeg" ||
    selfieFile.size < 1 ||
    selfieFile.size > maximumCaptureImageBytes ||
    livenessFiles.length < 6 ||
    livenessFiles.length > 8 ||
    livenessFiles.some((file) =>
      !(file instanceof File) ||
      file.type !== "image/jpeg" ||
      file.size < 1 ||
      file.size > maximumCaptureImageBytes,
    )
  ) {
    return NextResponse.json({ error: "Consent, names, one selfie, and six to eight liveness frames are required." }, { status: 400 });
  }

  const profile = await db.queryOne<{ photoKey: string | null; feeReference: string | null }>(
    `SELECT p.profile_photo_key AS "photoKey", p.escort_payment_reference AS "feeReference"
     FROM creator_profiles p
     WHERE p.user_id = ? AND p.escort_enabled = 1
       AND p.verification_status = 'pending' AND p.verification_reference = ?
       AND p.verification_job_id IS NULL`,
    [user.id, reference],
  );
  if (!profile?.photoKey || !profile.feeReference) {
    return NextResponse.json({ error: "Start a new verification session from your profile settings." }, { status: 409 });
  }
  const feePaid = await db.queryOne(
    "SELECT 1 FROM payments WHERE reference = ? AND status = 'success'",
    [profile.feeReference],
  );
  if (!feePaid) return NextResponse.json({ error: "The escort signup fee has not been confirmed." }, { status: 403 });

  const selfie = Buffer.from(await selfieFile.arrayBuffer());
  const liveness = await Promise.all(
    livenessFiles.map(async (file) => Buffer.from(await (file as File).arrayBuffer())),
  );
  const totalCaptureBytes = selfie.length + liveness.reduce((sum, frame) => sum + frame.length, 0);
  if (
    totalCaptureBytes > maximumRequestBytes ||
    !isJpeg(selfie) ||
    liveness.some((frame) => !isJpeg(frame))
  ) {
    return NextResponse.json({ error: "The camera returned invalid image frames. Please retry." }, { status: 400 });
  }

  let comparisonPhoto: Buffer;
  try {
    comparisonPhoto = decryptPrivateMedia(await readPrivateMedia(profile.photoKey));
  } catch (error) {
    console.error("Escort verification photo could not be loaded.", error);
    return NextResponse.json({ error: "Your encrypted profile photo could not be loaded." }, { status: 503 });
  }

  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const attemptError = await db.transaction(async (tx) => {
    const activeSession = await tx.queryOne(
      `SELECT 1 FROM creator_profiles
       WHERE user_id = ? AND verification_reference = ?
         AND verification_status = 'pending' AND verification_job_id IS NULL`,
      [user.id, reference],
    );
    if (!activeSession) return "stale";
    const recentAttemptsRow = await tx.queryOne<{ count: number | string }>(
      `SELECT COUNT(*) AS count FROM verification_attempts
       WHERE user_id = ? AND created_at >= ?`,
      [user.id, dayAgo],
    );
    if (Number(recentAttemptsRow?.count ?? 0) >= 5) return "limit";
    const inserted = await tx.execute(
      "INSERT INTO verification_attempts (user_id, reference) VALUES (?, ?) ON CONFLICT DO NOTHING",
      [user.id, reference],
    );
    return inserted.changes === 1 ? null : "duplicate";
  });
  if (attemptError === "limit") {
    return NextResponse.json({ error: "For safety, try again tomorrow after too many recent verification attempts." }, { status: 429 });
  }
  if (attemptError) {
    return NextResponse.json({ error: "This verification session was already used. Start a fresh session." }, { status: 409 });
  }

  try {
    const token = await createSmileIdToken(config, user.id);
    const body = new FormData();
    body.set("selfie_image", new Blob([toArrayBuffer(selfie)], { type: "image/jpeg" }), "selfie.jpg");
    body.set("comparison_image", new Blob([toArrayBuffer(comparisonPhoto)], { type: "image/jpeg" }), "profile-photo.jpg");
    body.set("comparison_image_type", "PORTRAIT");
    for (const [index, frame] of liveness.entries()) {
      body.append("liveness_images", new Blob([toArrayBuffer(frame)], { type: "image/jpeg" }), `liveness-${index + 1}.jpg`);
    }
    body.set("consent", JSON.stringify({
      granted: true,
      granted_at: new Date().toISOString(),
      notice_language: "EN",
      notice_privacy_policy_url: config.privacyNoticeUrl,
    }));
    body.set("user_details", JSON.stringify({
      given_names: givenNames,
      last_name: lastName,
      email: user.email,
    }));
    body.set("user_id", `mingleo-${user.id}`);
    body.set("callback_url", config.callbackUrl);
    body.set("partner_params", JSON.stringify({ mingleo_verification_reference: reference }));

    const response = await fetch(`${config.baseUrl}/v3/compare`, {
      method: "POST",
      headers: {
        "SmileID-Partner-ID": config.partnerId,
        "SmileID-Token": token,
        Accept: "application/json",
      },
      body,
      cache: "no-store",
    });
    const result: unknown = await response.json();
    if (
      response.status !== 202 ||
      typeof result !== "object" ||
      result === null ||
      !("job_id" in result) ||
      typeof result.job_id !== "string" ||
      !result.job_id.startsWith("job_")
    ) {
      throw new Error(`Smile ID did not accept the verification job (HTTP ${response.status}).`);
    }
    const saved = await db.execute(
      `UPDATE creator_profiles SET verification_job_id = ?
       WHERE user_id = ? AND verification_reference = ? AND verification_status = 'pending'`,
      [result.job_id, user.id, reference],
    );
    if (saved.changes !== 1) {
      return NextResponse.json({ error: "The verification session changed. Please start again." }, { status: 409 });
    }
    return NextResponse.json({ submitted: true, message: "Smile ID is checking your photo and live capture." }, { status: 202 });
  } catch (error) {
    console.error("Smile ID verification submission failed.", error);
    return NextResponse.json({ error: "Verification could not be submitted. Please try again." }, { status: 502 });
  }
}
