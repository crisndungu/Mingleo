import "server-only";
import type { User } from "@/lib/db";

export function isAdminUser(user: Pick<User, "email" | "is_admin"> | null | undefined): boolean {
  if (!user) return false;
  if (user.is_admin === 1) return true;
  const raw = process.env.ADMIN_EMAILS ?? "";
  const allowed = raw
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(user.email.toLowerCase());
}
