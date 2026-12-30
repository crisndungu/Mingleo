import { NextResponse } from "next/server";
import { isAdminUser } from "@/lib/admin";
import { getCurrentUser } from "@/lib/auth";
import { ensureDemoCommunitySeeded, seedChatsForUser } from "@/lib/seed";

export const runtime = "nodejs";

export async function POST() {
  try {
    const user = await getCurrentUser();
    const demoAllowed =
      process.env.NODE_ENV !== "production" ||
      process.env.ENABLE_DEMO_SEED === "true" ||
      process.env.INTASEND_TEST_MODE === "true" ||
      isAdminUser(user);

    if (!demoAllowed) {
      return NextResponse.json(
        { error: "Demo data seeding is disabled in live production mode." },
        { status: 403 },
      );
    }

    await ensureDemoCommunitySeeded();
    if (user && !isAdminUser(user)) {
      await seedChatsForUser(user.id, user.role);
    }

    return NextResponse.json({ seeded: true });
  } catch (error) {
    console.error("Demo seed failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Sample test data could not be loaded." },
      { status: 500 },
    );
  }
}
