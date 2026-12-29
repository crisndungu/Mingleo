import { NextResponse } from "next/server";
import { getDiscoverableCreators } from "@/lib/creators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  const creators = getDiscoverableCreators();
  return NextResponse.json({ creators });
}
