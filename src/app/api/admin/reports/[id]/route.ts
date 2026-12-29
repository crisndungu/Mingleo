import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isAdminUser } from "@/lib/admin";
import db from "@/lib/db";

export const runtime = "nodejs";

const validStatuses = new Set(["open", "reviewed", "dismissed", "action_taken"]);

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const admin = await getCurrentUser();
  if (!isAdminUser(admin) || !admin) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const { id } = await params;
  const reportId = Number(id);
  if (!Number.isSafeInteger(reportId) || reportId < 1) {
    return NextResponse.json({ error: "Invalid report ID." }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const report = await db.queryOne<{ id: number; reportedUserId: number; reason: string }>(
    'SELECT id, reported_user_id AS "reportedUserId", reason FROM reports WHERE id = ?',
    [reportId],
  );
  if (!report) {
    return NextResponse.json({ error: "Report not found." }, { status: 404 });
  }

  const banUser = body.banUser === true;
  const status = typeof body.status === "string" && validStatuses.has(body.status)
    ? body.status
    : banUser
      ? "action_taken"
      : "reviewed";
  const adminNote = typeof body.adminNote === "string" ? body.adminNote.trim().slice(0, 500) : "";

  if (banUser && report.reportedUserId === admin.id) {
    return NextResponse.json({ error: "You cannot ban your own admin account." }, { status: 400 });
  }

  await db.transaction(async (tx) => {
    await tx.execute(
      `UPDATE reports
       SET status = ?, admin_note = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [status, adminNote, admin.id, reportId],
    );

    if (banUser) {
      await tx.execute("UPDATE users SET banned_at = CURRENT_TIMESTAMP, banned_reason = ? WHERE id = ?", [
        adminNote || `Banned following report: ${report.reason}`,
        report.reportedUserId,
      ]);
    }
  });

  return NextResponse.json({ updated: true, status, banned: banUser });
}
