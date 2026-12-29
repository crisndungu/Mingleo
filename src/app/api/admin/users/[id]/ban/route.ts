import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isAdminUser } from "@/lib/admin";
import db from "@/lib/db";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const admin = await getCurrentUser();
  if (!isAdminUser(admin)) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const { id } = await params;
  const targetId = Number(id);
  if (!Number.isSafeInteger(targetId) || targetId < 1) {
    return NextResponse.json({ error: "Invalid user ID." }, { status: 400 });
  }
  if (admin && targetId === admin.id) {
    return NextResponse.json({ error: "You cannot ban your own admin account." }, { status: 400 });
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

  const action = body.action === "unban" ? "unban" : "ban";
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 300) : "";

  const target = await db.queryOne<{ id: number; is_admin: number }>(
    "SELECT id, is_admin FROM users WHERE id = ?",
    [targetId],
  );
  if (!target) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  if (action === "ban") {
    await db.execute("UPDATE users SET banned_at = CURRENT_TIMESTAMP, banned_reason = ? WHERE id = ?", [
      reason || "Banned by administrator",
      targetId,
    ]);
    return NextResponse.json({ banned: true });
  }

  await db.execute("UPDATE users SET banned_at = NULL, banned_reason = NULL WHERE id = ?", [targetId]);
  return NextResponse.json({ banned: false });
}
