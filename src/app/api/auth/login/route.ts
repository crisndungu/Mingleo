import { NextResponse } from "next/server";
import { setSession, verifyPassword } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import db, { type User } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  if (!(await checkRateLimit(`login:${ip}`, 15, 15 * 60 * 1000))) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Please wait a few minutes and try again." },
      { status: 429 },
    );
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid sign-in request." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid sign-in request." }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const user = await db.queryOne<
    Pick<User, "id" | "email"> & {
      password_hash: string;
      banned_at: string | Date | null;
      banned_reason: string | null;
    }
  >("SELECT id, email, password_hash, banned_at, banned_reason FROM users WHERE email = ?", [email]);

  if (!user || !verifyPassword(password, user.password_hash)) {
    return NextResponse.json({ error: "Email and password do not match." }, { status: 401 });
  }
  if (user.banned_at) {
    return NextResponse.json(
      {
        error: user.banned_reason
          ? `This account has been suspended: ${user.banned_reason}`
          : "This account has been suspended.",
      },
      { status: 403 },
    );
  }
  await setSession(user.id);
  return NextResponse.json({ ok: true });
}
