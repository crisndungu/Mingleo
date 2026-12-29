import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isAdminUser } from "@/lib/admin";

export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ user: null });
  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      displayName: user.display_name,
      country: user.country,
      role: user.role,
      membershipActive: Boolean(user.membership_active),
      isAdmin: isAdminUser(user),
      gender: user.gender ?? "unspecified",
    },
  });
}
