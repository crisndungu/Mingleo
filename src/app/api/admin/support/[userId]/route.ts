import { NextResponse } from "next/server";
import { isAdminUser } from "@/lib/admin";
import { getCurrentUser } from "@/lib/auth";
import db from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ userId: string }> },
) {
  const admin = await getCurrentUser();
  if (!isAdminUser(admin)) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const { userId: rawUserId } = await context.params;
  const userId = Number(rawUserId);
  if (!Number.isSafeInteger(userId) || userId < 1) {
    return NextResponse.json({ error: "Invalid user ID." }, { status: 400 });
  }

  const messages = await db.queryAll<{
    id: number;
    category: string;
    senderRole: "user" | "admin";
    body: string;
    status: string;
    createdAt: string;
  }>(
    `SELECT id, category, sender_role AS "senderRole", body, status, created_at AS "createdAt"
     FROM support_messages
     WHERE user_id = ?
     ORDER BY id ASC`,
    [userId],
  );

  return NextResponse.json({ messages });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ userId: string }> },
) {
  const admin = await getCurrentUser();
  if (!isAdminUser(admin)) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const { userId: rawUserId } = await context.params;
  const userId = Number(rawUserId);
  if (!Number.isSafeInteger(userId) || userId < 1) {
    return NextResponse.json({ error: "Invalid user ID." }, { status: 400 });
  }

  const body = (await request.json()) as { message?: unknown; status?: unknown };
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const status = body.status === "resolved" ? "resolved" : "replied";

  if (!message && status !== "resolved") {
    return NextResponse.json({ error: "Write a reply before sending." }, { status: 400 });
  }

  if (message) {
    if (message.length > 1000) {
      return NextResponse.json({ error: "Reply must be 1,000 characters or fewer." }, { status: 400 });
    }
    const latest = await db.queryOne<{ category: string }>(
      "SELECT category FROM support_messages WHERE user_id = ? ORDER BY id DESC LIMIT 1",
      [userId],
    );
    await db.execute(
      `INSERT INTO support_messages (user_id, category, sender_role, body, status)
       VALUES (?, ?, 'admin', ?, ?)`,
      [userId, latest?.category ?? "General Help", message, status],
    );
  }

  await db.execute("UPDATE support_messages SET status = ? WHERE user_id = ?", [status, userId]);

  const messages = await db.queryAll<{
    id: number;
    category: string;
    senderRole: "user" | "admin";
    body: string;
    status: string;
    createdAt: string;
  }>(
    `SELECT id, category, sender_role AS "senderRole", body, status, created_at AS "createdAt"
     FROM support_messages
     WHERE user_id = ?
     ORDER BY id ASC`,
    [userId],
  );

  return NextResponse.json({ messages });
}
