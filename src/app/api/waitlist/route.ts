import { NextResponse } from "next/server";
import { countries } from "@/lib/data";
import db from "@/lib/db";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = (await request.json()) as Record<string, unknown>;
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const country = typeof body.country === "string" ? body.country : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (!countries.some((item) => item.code === country)) {
    return NextResponse.json({ error: "Choose a supported country." }, { status: 400 });
  }
  await db.execute(
    "INSERT INTO waitlist (email, country) VALUES (?, ?) ON CONFLICT DO NOTHING",
    [email, country],
  );
  return NextResponse.json({ ok: true });
}
