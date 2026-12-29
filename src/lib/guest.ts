import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const guestCookieName = "mingleo_guest";
const guestMaxAge = 60 * 60 * 24 * 30; // 30 days

function guestSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be set in production.");
  }
  return secret ?? "local-development-only-secret";
}

function signGuestToken(token: string) {
  return createHmac("sha256", guestSecret()).update(`guest:${token}`).digest("base64url");
}

export async function getGuestToken(): Promise<string | null> {
  const store = await cookies();
  const raw = store.get(guestCookieName)?.value;
  if (!raw) return null;
  const [token, supplied] = raw.split(".");
  if (!token || !supplied || !/^[0-9a-f-]{36}$/.test(token)) return null;
  const expected = Buffer.from(signGuestToken(token));
  const actual = Buffer.from(supplied);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return null;
  }
  return token;
}

export async function getOrCreateGuestToken(): Promise<string> {
  const existing = await getGuestToken();
  if (existing) return existing;
  const token = randomUUID();
  const store = await cookies();
  store.set(guestCookieName, `${token}.${signGuestToken(token)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: guestMaxAge,
  });
  return token;
}
