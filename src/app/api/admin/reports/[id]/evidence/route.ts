import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isAdminUser } from "@/lib/admin";
import { readReportEvidence } from "@/lib/private-media";
import db from "@/lib/db";

export const runtime = "nodejs";

function contentTypeFor(key: string) {
  if (key.endsWith(".png")) return "image/png";
  if (key.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const admin = await getCurrentUser();
  if (!isAdminUser(admin)) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const { id } = await params;
  const reportId = Number(id);
  if (!Number.isSafeInteger(reportId) || reportId < 1) {
    return NextResponse.json({ error: "Report not found." }, { status: 404 });
  }

  const row = db
    .prepare("SELECT evidence_key AS evidenceKey FROM reports WHERE id = ?")
    .get(reportId) as { evidenceKey: string | null } | undefined;

  if (!row?.evidenceKey) {
    return NextResponse.json({ error: "No evidence attached to this report." }, { status: 404 });
  }

  try {
    const bytes = await readReportEvidence(row.evidenceKey);
    const body = new ArrayBuffer(bytes.length);
    new Uint8Array(body).set(bytes);
    return new Response(body, {
      headers: {
        "Content-Type": contentTypeFor(row.evidenceKey),
        "Content-Length": String(bytes.length),
        "Cache-Control": "private, no-store, max-age=0",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Evidence image could not be loaded." }, { status: 404 });
  }
}
