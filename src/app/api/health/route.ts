import { NextResponse } from "next/server";
import { diagnoseBotProvider, getActiveBotProvider } from "@/lib/ai-bot";
import { diagnosePhotoScanner, getPhotoScannerProvider } from "@/lib/safety";
import db, { isPostgres } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await db.queryOne("SELECT 1 AS ok");
    const checkBot = new URL(request.url).searchParams.get("checkBot") === "1";
    const [botDiag, photoDiag] = checkBot
      ? await Promise.all([diagnoseBotProvider(), diagnosePhotoScanner()])
      : [undefined, undefined];
    return NextResponse.json({
      ok: true,
      backend: isPostgres ? "postgres" : "sqlite",
      botProvider: getActiveBotProvider(),
      photoScanner: getPhotoScannerProvider(),
      ...(botDiag ? { botDiag } : {}),
      ...(photoDiag ? { photoDiag } : {}),
    });
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error ? String(error.code) : "UNKNOWN";
    const message = error instanceof Error ? error.message : "Database check failed";
    console.error("Health check failed:", code, message);
    return NextResponse.json(
      { ok: false, backend: isPostgres ? "postgres" : "sqlite", code },
      { status: 500 },
    );
  }
}
