import "server-only";
import db from "@/lib/db";

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  return "unknown";
}

/**
 * Sliding-window rate limiter backed by Postgres (Supabase) or SQLite.
 * Returns true if the request is allowed, false if the limit was exceeded.
 */
export async function checkRateLimit(bucket: string, maxRequests: number, windowMs: number): Promise<boolean> {
  const now = Date.now();
  const cutoff = now - windowMs;

  // Opportunistic cleanup (5% of requests) avoids a DELETE round-trip on every API call at scale
  if (Math.random() < 0.05) {
    await db.execute("DELETE FROM rate_limits WHERE created_at < ?", [cutoff]);
  }

  const row = await db.queryOne<{ count: number | string }>(
    "SELECT COUNT(*) AS count FROM rate_limits WHERE bucket = ? AND created_at >= ?",
    [bucket, cutoff],
  );
  if (Number(row?.count ?? 0) >= maxRequests) {
    return false;
  }
  await db.execute("INSERT INTO rate_limits (bucket, created_at) VALUES (?, ?)", [bucket, now]);
  return true;
}
