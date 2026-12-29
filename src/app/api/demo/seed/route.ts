import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ensureDemoCommunitySeeded, seedChatsForUser } from "@/lib/seed";

export const runtime = "nodejs";

export async function POST() {
  const demoAllowed =
    process.env.NODE_ENV !== "production" ||
    process.env.ENABLE_DEMO_SEED === "true" ||
    process.env.INTASEND_TEST_MODE === "true";

  if (!demoAllowed) {
    return NextResponse.json(
      { error: "Demo data seeding is disabled in live production mode." },
      { status: 403 },
    );
  }

  const user = await getCurrentUser();
  await ensureDemoCommunitySeeded();
  if (user) {
    await seedChatsForUser(user.id, user.role);
  }

  return NextResponse.json({ seeded: true });
}
