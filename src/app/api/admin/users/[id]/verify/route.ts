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

  const status = body.status === "verified" ? "verified" : body.status === "rejected" ? "rejected" : null;
  if (!status) {
    return NextResponse.json({ error: "Choose 'verified' or 'rejected'." }, { status: 400 });
  }

  const profile = await db.queryOne("SELECT user_id FROM creator_profiles WHERE user_id = ?", [targetId]);

  if (!profile) {
    await db.execute("INSERT INTO creator_profiles (user_id, verification_status) VALUES (?, ?)", [
      targetId,
      status,
    ]);
  } else {
    await db.execute(
      "UPDATE creator_profiles SET verification_status = ?, verification_job_id = NULL WHERE user_id = ?",
      [status, targetId],
    );
  }

  return NextResponse.json({ updated: true, verificationStatus: status });
}
