import { NextResponse } from "next/server";
import { createSmileIdToken, getSmileIdConfiguration, isValidSmileIdWebhook } from "@/lib/smile-id";
import db from "@/lib/db";

export const runtime = "nodejs";

function objectValue(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

export async function POST(request: Request) {
  const config = getSmileIdConfiguration();
  if (!config) return NextResponse.json({ error: "Smile ID verification is not configured." }, { status: 503 });
  if (!isValidSmileIdWebhook(
    request.headers.get("response-signature"),
    request.headers.get("response-timestamp"),
    config,
  )) {
    return NextResponse.json({ error: "Invalid or expired Smile ID webhook signature." }, { status: 401 });
  }

  let payload: Record<string, unknown> | null;
  try {
    payload = objectValue(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid Smile ID webhook payload." }, { status: 400 });
  }
  if (!payload || payload.product !== "smart_selfie_compare") {
    return NextResponse.json({ error: "Unexpected Smile ID verification product." }, { status: 400 });
  }
  const partnerParams = objectValue(payload.partner_params);
  const reference = partnerParams?.mingleo_verification_reference;
  const headerJobId = request.headers.get("smileid-job-id");
  const payloadJobId = partnerParams?.job_id;
  if (headerJobId && payloadJobId && headerJobId !== payloadJobId) {
    return NextResponse.json({ error: "Smile ID job identifiers do not match." }, { status: 400 });
  }
  const jobId = headerJobId ?? payloadJobId;
  const reportedStatus = typeof payload.status === "string" ? payload.status.toLowerCase() : "";
  if (
    typeof reference !== "string" ||
    typeof jobId !== "string" ||
    !jobId.startsWith("job_") ||
    !["clear", "block", "attention", "error"].includes(reportedStatus)
  ) {
    return NextResponse.json({ error: "Smile ID webhook is missing verification identifiers." }, { status: 400 });
  }

  const profile = await db.queryOne<{ userId: number }>(
    `SELECT user_id AS "userId"
     FROM creator_profiles
     WHERE verification_reference = ? AND verification_job_id = ?
       AND verification_status = 'pending' AND escort_enabled = 1`,
    [reference, jobId],
  );
  if (!profile) return NextResponse.json({ received: true, ignored: true });

  try {
    const token = await createSmileIdToken(config, profile.userId);
    const statusResponse = await fetch(
      `${config.baseUrl}/v3/status/${encodeURIComponent(jobId)}`,
      {
        headers: {
          "SmileID-Partner-ID": config.partnerId,
          "SmileID-Token": token,
          Accept: "application/json",
        },
        cache: "no-store",
      },
    );
    const authoritative = objectValue(await statusResponse.json());
    if (
      (statusResponse.status !== 200 && statusResponse.status !== 202) ||
      authoritative?.job_id !== jobId ||
      authoritative.user_id !== `mingleo-${profile.userId}` ||
      typeof authoritative.status !== "string" ||
      authoritative.status.toLowerCase() !== reportedStatus
    ) {
      console.error("Smile ID webhook did not match the authoritative verification status.");
      return NextResponse.json({ error: "Smile ID verification status could not be confirmed." }, { status: 502 });
    }

    const verifiedStatus = reportedStatus === "clear"
      ? "verified"
      : reportedStatus === "block" || reportedStatus === "attention"
        ? "rejected"
        : reportedStatus === "error"
          ? "not_started"
          : "pending";
    await db.execute(
      `UPDATE creator_profiles
       SET verification_status = ?,
           verification_job_id = CASE WHEN ? = 'not_started' THEN NULL ELSE verification_job_id END
       WHERE user_id = ? AND verification_reference = ? AND verification_job_id = ?
         AND verification_status = 'pending'`,
      [verifiedStatus, verifiedStatus, profile.userId, reference, jobId],
    );
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Smile ID verification status could not be checked.", error);
    return NextResponse.json({ error: "Smile ID verification status could not be checked." }, { status: 502 });
  }
}
