import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { maximumAvatarBytes, removeReportEvidence, saveReportEvidence } from "@/lib/private-media";
import { detectImageExtension } from "@/lib/safety";
import db from "@/lib/db";

export const runtime = "nodejs";

const allowedReasons = new Set([
  "Harassment or abuse",
  "Asking for off-platform payment",
  "Sharing prohibited contact details",
  "Spam or scam",
  "Underage or safety concern",
  "Non-consensual or inappropriate content",
  "Other",
]);

const maximumRequestBytes = maximumAvatarBytes + 1024 * 1024;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to submit a report." }, { status: 401 });

  if (!(await checkRateLimit(`report:${user.id}`, 10, 60 * 60 * 1000))) {
    return NextResponse.json({ error: "You have submitted too many reports recently. Please wait before submitting another." }, { status: 429 });
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > maximumRequestBytes) {
    return NextResponse.json({ error: "Evidence image must be 5 MB or smaller." }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid report submission." }, { status: 400 });
  }

  const reportedUserId = Number(form.get("reportedUserId"));
  const conversationIdRaw = form.get("conversationId");
  const conversationId =
    typeof conversationIdRaw === "string" && conversationIdRaw.trim() !== ""
      ? Number(conversationIdRaw)
      : null;
  const reason = typeof form.get("reason") === "string" ? String(form.get("reason")).trim() : "";
  const details = typeof form.get("details") === "string" ? String(form.get("details")).trim() : "";
  const evidence = form.get("evidence");

  if (!Number.isSafeInteger(reportedUserId) || reportedUserId < 1 || reportedUserId === user.id) {
    return NextResponse.json({ error: "Choose a valid user to report." }, { status: 400 });
  }
  if (conversationId !== null && (!Number.isSafeInteger(conversationId) || conversationId < 1)) {
    return NextResponse.json({ error: "Invalid conversation reference." }, { status: 400 });
  }
  if (!allowedReasons.has(reason)) {
    return NextResponse.json({ error: "Select a valid report reason." }, { status: 400 });
  }
  if (details.length < 10 || details.length > 1000) {
    return NextResponse.json(
      { error: "Please include at least 10 characters explaining what happened (up to 1,000)." },
      { status: 400 },
    );
  }

  const targetExists = await db.queryOne("SELECT id FROM users WHERE id = ?", [reportedUserId]);
  if (!targetExists) {
    return NextResponse.json({ error: "Reported user was not found." }, { status: 404 });
  }

  let evidenceKey: string | null = null;
  if (evidence instanceof File && evidence.size > 0) {
    if (evidence.size > maximumAvatarBytes) {
      return NextResponse.json({ error: "Evidence image must be 5 MB or smaller." }, { status: 400 });
    }
    const bytes = Buffer.from(await evidence.arrayBuffer());
    const ext = detectImageExtension(evidence.type, bytes);
    if (!ext) {
      return NextResponse.json({ error: "Upload a valid JPEG, PNG, or WebP screenshot." }, { status: 400 });
    }
    evidenceKey = `${randomUUID()}.${ext}`;
    try {
      await saveReportEvidence(evidenceKey, bytes);
    } catch (error) {
      console.error("Report evidence could not be saved.", error);
      return NextResponse.json({ error: "Screenshot proof could not be saved." }, { status: 500 });
    }
  }

  try {
    const result = await db.execute(
      `INSERT INTO reports (reporter_id, reported_user_id, conversation_id, reason, details, evidence_key)
       VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
      [user.id, reportedUserId, conversationId, reason, details, evidenceKey],
    );
    return NextResponse.json({ id: Number(result.lastInsertRowid), submitted: true }, { status: 201 });
  } catch (error) {
    if (evidenceKey) {
      try {
        await removeReportEvidence(evidenceKey);
      } catch {
        // ignore cleanup error
      }
    }
    console.error("Report could not be saved.", error);
    return NextResponse.json({ error: "Your report could not be saved." }, { status: 500 });
  }
}
