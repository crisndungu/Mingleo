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
 * Sliding-window SQLite rate limiter.
 * Returns true if the request is allowed, false if the limit was exceeded.
 */
export function checkRateLimit(bucket: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const cutoff = now - windowMs;

  const check = db.transaction(() => {
    db.prepare("DELETE FROM rate_limits WHERE bucket = ? AND created_at < ?").run(bucket, cutoff);
    const row = db
      .prepare("SELECT COUNT(*) AS count FROM rate_limits WHERE bucket = ? AND created_at >= ?")
      .get(bucket, cutoff) as { count: number };
    if (row.count >= maxRequests) {
      return false;
    }
    db.prepare("INSERT INTO rate_limits (bucket, created_at) VALUES (?, ?)").run(bucket, now);
    return true;
  });

  return check();
}
