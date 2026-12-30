import { NextResponse } from "next/server";
import { isAdminUser } from "@/lib/admin";
import { getCurrentUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import db from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_CATEGORIES = new Set([
  "Verification & Tick",
  "Payouts & Earnings",
  "Profile & Content",
  "Safety & Report",
  "General Help",
]);

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to contact support." }, { status: 401 });
  if (isAdminUser(user)) {
    return NextResponse.json({ error: "Use the Admin Support Desk." }, { status: 403 });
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
    [user.id],
  );

  return NextResponse.json({ messages });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to contact support." }, { status: 401 });
  if (isAdminUser(user)) {
    return NextResponse.json({ error: "Administrator accounts cannot open user tickets." }, { status: 403 });
  }
  if (!(await checkRateLimit(`support:${user.id}`, 20, 60 * 60 * 1000))) {
    return NextResponse.json({ error: "Too many support messages. Please wait before sending more." }, { status: 429 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid support request." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid support request." }, { status: 400 });
  }

  const rawCategory = typeof body.category === "string" ? body.category.trim() : "General Help";
  const category = ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : "General Help";
  const message = typeof body.message === "string" ? body.message.trim() : "";

  if (!message || message.length > 1000) {
    return NextResponse.json({ error: "Message must be between 1 and 1,000 characters." }, { status: 400 });
  }

  await db.execute(
    `INSERT INTO support_messages (user_id, category, sender_role, body, status)
     VALUES (?, ?, 'user', ?, 'open')`,
    [user.id, category, message],
  );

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
    [user.id],
  );

  return NextResponse.json({ messages }, { status: 201 });
}
