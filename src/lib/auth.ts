import "server-only";
import { createHmac, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import db, { type User } from "@/lib/db";

const cookieName = "mingleo_session";
const sessionMaxAge = 60 * 60 * 24 * 14;

function sessionSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be set in production.");
  }
  return secret ?? "local-development-only-secret";
}

export function hashPassword(password: string) {
  const salt = randomUUID();
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string) {
  const [salt, savedHash] = stored.split(":");
  if (!salt || !savedHash) return false;
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(savedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function signature(payload: string) {
  return createHmac("sha256", sessionSecret()).update(payload).digest("base64url");
}

export async function setSession(userId: number) {
  const payload = Buffer.from(
    JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + sessionMaxAge }),
  ).toString("base64url");
  const store = await cookies();
  store.set(cookieName, `${payload}.${signature(payload)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: sessionMaxAge,
  });
}

export async function clearSession() {
  const store = await cookies();
  store.delete(cookieName);
}

export async function getCurrentUser(): Promise<User | null> {
  const store = await cookies();
  const value = store.get(cookieName)?.value;
  if (!value) return null;
  const [payload, suppliedSignature] = value.split(".");
  if (!payload || !suppliedSignature) return null;
  const expectedSignature = Buffer.from(signature(payload));
  const actualSignature = Buffer.from(suppliedSignature);
  if (
    expectedSignature.length !== actualSignature.length ||
    !timingSafeEqual(expectedSignature, actualSignature)
  ) {
    return null;
  }

  let session: { sub: number; exp: number };
  try {
    session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!Number.isInteger(session.sub) || session.exp <= Date.now() / 1000) return null;

  return (
    (db
      .prepare(
        `SELECT id, email, display_name, country, role,
                CASE WHEN role = 'companion' AND membership_active = 1
                  AND membership_expires_at > CURRENT_TIMESTAMP THEN 1 ELSE 0 END AS membership_active,
                membership_expires_at, bio, interests, age_confirmed,
                is_admin, banned_at, banned_reason
         FROM users WHERE id = ? AND banned_at IS NULL`,
      )
      .get(session.sub) as User | undefined) ?? null
  );
}
