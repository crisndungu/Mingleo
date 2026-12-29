import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import db from "@/lib/db";

export const runtime = "nodejs";

const goals = new Set(["find_company", "earn_as_companion", "learn_safety"]);

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to save your welcome preferences." }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Choose one of the welcome options." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Choose one of the welcome options." }, { status: 400 });
  }
  const goal = typeof body.goal === "string" ? body.goal : "";
  if (!goals.has(goal)) {
    return NextResponse.json({ error: "Choose one of the welcome options." }, { status: 400 });
  }

  await db.execute(
    `INSERT INTO onboarding_responses (user_id, goal)
     VALUES (?, ?)
     ON CONFLICT(user_id) DO UPDATE SET goal = excluded.goal, created_at = CURRENT_TIMESTAMP`,
    [user.id, goal],
  );
  return NextResponse.json({ saved: true });
}
