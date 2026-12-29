import { NextResponse } from "next/server";
import { setSession, verifyPassword } from "@/lib/auth";
import db, { type User } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = (await request.json()) as Record<string, unknown>;
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const user = db
    .prepare(
      "SELECT id, email, password_hash, banned_at, banned_reason FROM users WHERE email = ?",
    )
    .get(email) as
    | (Pick<User, "id" | "email"> & { password_hash: string; banned_at: string | null; banned_reason: string | null })
    | undefined;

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
