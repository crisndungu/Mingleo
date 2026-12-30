import { NextResponse } from "next/server";
import { PRIMARY_ADMIN_EMAIL } from "@/lib/admin";
import { countries } from "@/lib/data";
import { hashPassword, setSession } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import db from "@/lib/db";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  if (!(await checkRateLimit(`signup:${ip}`, 15, 60 * 60 * 1000))) {
    return NextResponse.json(
      { error: "Too many signup attempts from this connection. Please try again later." },
      { status: 429 },
    );
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid signup request." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid signup request." }, { status: 400 });
  }

  const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const country = typeof body.country === "string" ? body.country : "";
  const role = body.role === "companion" ? "companion" : "member";
  const gender = body.gender === "male" || body.gender === "female" ? body.gender : "unspecified";
  const bio = typeof body.bio === "string" ? body.bio.trim().slice(0, 240) : "";
  const interests =
    typeof body.interests === "string" ? body.interests.trim().slice(0, 160) : "";

  if (displayName.length < 2 || displayName.length > 50) {
    return NextResponse.json({ error: "Please enter a name between 2 and 50 characters." }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (password.length < 10 || password.length > 128) {
    return NextResponse.json({ error: "Use a password with at least 10 characters." }, { status: 400 });
  }
  if (!countries.some((item) => item.code === country)) {
    return NextResponse.json({ error: "Choose a supported country." }, { status: 400 });
  }
  if (email === PRIMARY_ADMIN_EMAIL && role === "companion") {
    return NextResponse.json(
      { error: "The administrator account cannot register as a companion." },
      { status: 403 },
    );
  }
  if (role === "companion" && country !== "KE") {
    return NextResponse.json(
      { error: "Companion membership is currently available in Kenya." },
      { status: 400 },
    );
  }
  if (body.ageConfirmed !== true) {
    return NextResponse.json({ error: "Mingleo is for adults aged 18 and over." }, { status: 400 });
  }
  if (role === "companion" && bio.length < 20) {
    return NextResponse.json({ error: "Add a short introduction of at least 20 characters." }, { status: 400 });
  }
  if (await db.queryOne("SELECT id FROM users WHERE email = ?", [email])) {
    return NextResponse.json({ error: "An account already exists for that email." }, { status: 409 });
  }

  const result = await db.execute(
    "INSERT INTO users (email, password_hash, display_name, country, role, bio, interests, age_confirmed, gender) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?) RETURNING id",
    [email, hashPassword(password), displayName, country, role, bio, interests, gender],
  );
  if (role === "companion" && result.lastInsertRowid) {
    await db.execute("INSERT INTO creator_profiles (user_id) VALUES (?)", [result.lastInsertRowid]);
  }
  await setSession(Number(result.lastInsertRowid));
  return NextResponse.json({ ok: true }, { status: 201 });
}
