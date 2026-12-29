import { NextResponse } from "next/server";
import { getDiscoverableCreators } from "@/lib/creators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const creators = await getDiscoverableCreators();
  return NextResponse.json({ creators });
}
