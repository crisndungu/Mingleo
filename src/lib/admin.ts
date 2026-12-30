import "server-only";
import type { User } from "@/lib/db";

export const PRIMARY_ADMIN_EMAIL = "crisndunguw@gmail.com";

export function isAdminUser(
  user: Pick<User, "email" | "is_admin" | "banned_at"> | null | undefined,
): boolean {
  if (!user || user.banned_at) return false;
  return user.email.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL;
}
