import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isAdminUser } from "@/lib/admin";
import db from "@/lib/db";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!isAdminUser(user)) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const { id } = await context.params;
  const conversationId = Number(id);
  if (!Number.isSafeInteger(conversationId) || conversationId < 1) {
    return NextResponse.json({ error: "Invalid conversation ID." }, { status: 400 });
  }

  const body = (await request.json()) as { warning?: unknown };
  const warning = typeof body.warning === "string" ? body.warning.trim().slice(0, 300) : "";

  if (!warning) {
    await db.execute(
      "UPDATE conversations SET admin_warning = NULL, admin_warned_at = NULL WHERE id = ?",
      [conversationId],
    );
    return NextResponse.json({ cleared: true });
  }

  await db.execute(
    "UPDATE conversations SET admin_warning = ?, admin_warned_at = CURRENT_TIMESTAMP WHERE id = ?",
    [warning, conversationId],
  );
  return NextResponse.json({ warned: true, warning });
}
