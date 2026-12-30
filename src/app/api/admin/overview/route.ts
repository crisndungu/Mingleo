import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isAdminUser } from "@/lib/admin";
import db from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!isAdminUser(user)) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const reports = await db.queryAll(
    `SELECT
      r.id,
      r.reason,
      r.details,
      r.status,
      r.admin_note AS "adminNote",
      r.conversation_id AS "conversationId",
      CASE WHEN r.evidence_key IS NOT NULL THEN 1 ELSE 0 END AS "hasEvidence",
      r.created_at AS "createdAt",
      r.reviewed_at AS "reviewedAt",
      rep.id AS "reporterId",
      rep.display_name AS "reporterName",
      rep.email AS "reporterEmail",
      tar.id AS "reportedUserId",
      tar.display_name AS "reportedUserName",
      tar.email AS "reportedUserEmail",
      tar.role AS "reportedUserRole",
      tar.banned_at AS "reportedUserBannedAt"
    FROM reports r
    JOIN users rep ON rep.id = r.reporter_id
    JOIN users tar ON tar.id = r.reported_user_id
    ORDER BY CASE WHEN r.status = 'open' THEN 0 ELSE 1 END, r.created_at DESC, r.id DESC`,
  );

  const users = await db.queryAll(
    `SELECT
      u.id,
      u.display_name AS "displayName",
      u.email,
      u.country,
      u.role,
      u.membership_active AS "membershipActive",
      u.is_admin AS "isAdmin",
      u.banned_at AS "bannedAt",
      u.banned_reason AS "bannedReason",
      u.created_at AS "createdAt",
      COALESCE(p.creator_enabled, 0) AS "creatorEnabled",
      COALESCE(p.escort_enabled, 0) AS "escortEnabled",
      COALESCE(p.verification_status, 'not_started') AS "verificationStatus",
      CASE WHEN p.profile_photo_key IS NOT NULL THEN 1 ELSE 0 END AS "hasProfilePhoto",
      (SELECT COUNT(*) FROM creator_content c WHERE c.creator_id = u.id) AS "postCount",
      (SELECT COUNT(*) FROM reports r WHERE r.reported_user_id = u.id) AS "reportCount"
    FROM users u
    LEFT JOIN creator_profiles p ON p.user_id = u.id
    ORDER BY u.created_at DESC, u.id DESC`,
  );

  const content = await db.queryAll(
    `SELECT
      c.id,
      c.creator_id AS "creatorId",
      u.display_name AS "creatorName",
      u.email AS "creatorEmail",
      u.role AS "creatorRole",
      COALESCE(p.creator_enabled, 0) AS "creatorEnabled",
      COALESCE(p.escort_enabled, 0) AS "escortEnabled",
      COALESCE(p.verification_status, 'not_started') AS "verificationStatus",
      c.title,
      c.preview AS "caption",
      c.media_type AS "mediaType",
      c.is_view_once AS "isViewOnce",
      c.price_kes AS "priceKes",
      c.created_at AS "createdAt"
    FROM creator_content c
    JOIN users u ON u.id = c.creator_id
    LEFT JOIN creator_profiles p ON p.user_id = u.id
    ORDER BY c.created_at DESC, c.id DESC
    LIMIT 300`,
  );

  const conversations = await db.queryAll(
    `SELECT
      cv.id,
      cv.kind,
      cv.status,
      cv.admin_warning AS "adminWarning",
      cv.admin_warned_at AS "adminWarnedAt",
      cv.created_at AS "createdAt",
      m.id AS "memberId",
      m.display_name AS "memberName",
      m.email AS "memberEmail",
      cp.id AS "companionId",
      cp.display_name AS "companionName",
      cp.email AS "companionEmail",
      (SELECT COUNT(*) FROM messages msg WHERE msg.conversation_id = cv.id) AS "messageCount",
      (SELECT COUNT(*) FROM messages msg WHERE msg.conversation_id = cv.id AND msg.image_key IS NOT NULL) AS "imageCount",
      (SELECT COUNT(*) FROM reports r WHERE r.conversation_id = cv.id) AS "reportCount"
    FROM conversations cv
    JOIN users m ON m.id = cv.member_id
    JOIN users cp ON cp.id = cv.companion_id
    ORDER BY
      CASE WHEN cv.admin_warning IS NOT NULL THEN 0 ELSE 1 END,
      (SELECT COUNT(*) FROM reports r WHERE r.conversation_id = cv.id) DESC,
      cv.id DESC
    LIMIT 100`,
  );

  const paymentRows = await db.queryAll<{
    purpose: string;
    amount: number;
    currency: string;
    createdAt: string;
  }>(
    `SELECT purpose, amount, currency, created_at AS "createdAt"
     FROM payments WHERE status = 'success'`,
  );

  const guestPaymentRows = await db.queryAll<{
    amount: number;
    currency: string;
    createdAt: string;
  }>(
    `SELECT amount, currency, created_at AS "createdAt"
     FROM guest_payments WHERE status = 'success'`,
  );

  const creatorEarningRows = await db.queryAll<{
    creatorId: number;
    amount: number;
    status: string;
    createdAt: string;
  }>(
    `SELECT creator_id AS "creatorId", amount, status, created_at AS "createdAt"
     FROM creator_earnings`,
  );

  const companionEarningRows = await db.queryAll<{
    companionId: number;
    amount: number;
    status: string;
    createdAt: string;
  }>(
    `SELECT companion_id AS "companionId", amount, status, created_at AS "createdAt"
     FROM earnings`,
  );

  const creatorLedger = await db.queryAll<{
    userId: number;
    displayName: string;
    email: string;
    country: string;
    role: string;
    creatorEnabled: number;
    escortEnabled: number;
    verificationStatus: string;
    postCount: number;
    unlockCount: number;
    creatorPendingKes: number;
    creatorPaidKes: number;
    companionPendingUsd: number;
    companionPaidUsd: number;
    payoutMethod: string | null;
  }>(
    `SELECT
      u.id AS "userId",
      u.display_name AS "displayName",
      u.email,
      u.country,
      u.role,
      COALESCE(p.creator_enabled, 0) AS "creatorEnabled",
      COALESCE(p.escort_enabled, 0) AS "escortEnabled",
      COALESCE(p.verification_status, 'not_started') AS "verificationStatus",
      (SELECT COUNT(*) FROM creator_content c WHERE c.creator_id = u.id) AS "postCount",
      (SELECT COUNT(*) FROM content_unlocks x JOIN creator_content c ON c.id = x.content_id WHERE c.creator_id = u.id)
        + (SELECT COUNT(*) FROM guest_content_unlocks gx JOIN creator_content c ON c.id = gx.content_id WHERE c.creator_id = u.id) AS "unlockCount",
      COALESCE((SELECT SUM(CASE WHEN ce.status = 'pending' THEN ce.amount ELSE 0 END) FROM creator_earnings ce WHERE ce.creator_id = u.id), 0) AS "creatorPendingKes",
      COALESCE((SELECT SUM(CASE WHEN ce.status = 'paid' THEN ce.amount ELSE 0 END) FROM creator_earnings ce WHERE ce.creator_id = u.id), 0) AS "creatorPaidKes",
      COALESCE((SELECT SUM(CASE WHEN e.status = 'pending' THEN e.amount ELSE 0 END) FROM earnings e WHERE e.companion_id = u.id), 0) AS "companionPendingUsd",
      COALESCE((SELECT SUM(CASE WHEN e.status = 'paid' THEN e.amount ELSE 0 END) FROM earnings e WHERE e.companion_id = u.id), 0) AS "companionPaidUsd",
      (SELECT pr.method FROM payout_recipients pr WHERE pr.user_id = u.id LIMIT 1) AS "payoutMethod"
    FROM users u
    LEFT JOIN creator_profiles p ON p.user_id = u.id
    WHERE u.role = 'companion'
       OR COALESCE(p.creator_enabled, 0) = 1
       OR COALESCE(p.escort_enabled, 0) = 1
       OR EXISTS (SELECT 1 FROM creator_earnings ce WHERE ce.creator_id = u.id)
       OR EXISTS (SELECT 1 FROM earnings e WHERE e.companion_id = u.id)`,
  );

  creatorLedger.sort((a, b) => {
    const aPending = Number(a.creatorPendingKes) + Number(a.companionPendingUsd) * 130;
    const bPending = Number(b.creatorPendingKes) + Number(b.companionPendingUsd) * 130;
    if (bPending !== aPending) return bPending - aPending;
    return Number(b.unlockCount) - Number(a.unlockCount);
  });

  let grossRevenueKes = 0;
  let grossRevenueUsd = 0;
  const purposeMap = new Map<string, { purpose: string; count: number; amountKes: number; amountUsd: number }>();

  for (const p of paymentRows) {
    if (p.currency === "KES") grossRevenueKes += Number(p.amount);
    else if (p.currency === "USD") grossRevenueUsd += Number(p.amount);
    const entry = purposeMap.get(p.purpose) ?? { purpose: p.purpose, count: 0, amountKes: 0, amountUsd: 0 };
    entry.count += 1;
    if (p.currency === "KES") entry.amountKes += Number(p.amount);
    else if (p.currency === "USD") entry.amountUsd += Number(p.amount);
    purposeMap.set(p.purpose, entry);
  }

  for (const gp of guestPaymentRows) {
    if (gp.currency === "KES") grossRevenueKes += Number(gp.amount);
    const entry = purposeMap.get("creator_content") ?? { purpose: "creator_content", count: 0, amountKes: 0, amountUsd: 0 };
    entry.count += 1;
    if (gp.currency === "KES") entry.amountKes += Number(gp.amount);
    purposeMap.set("creator_content", entry);
  }

  let creatorEarnedPendingKes = 0;
  let creatorEarnedPaidKes = 0;
  for (const ce of creatorEarningRows) {
    if (ce.status === "paid") creatorEarnedPaidKes += Number(ce.amount);
    else creatorEarnedPendingKes += Number(ce.amount);
  }

  let companionEarnedPendingUsd = 0;
  let companionEarnedPaidUsd = 0;
  for (const e of companionEarningRows) {
    if (e.status === "paid") companionEarnedPaidUsd += Number(e.amount);
    else companionEarnedPendingUsd += Number(e.amount);
  }

  // Build 14-day daily revenue & creator-earnings series
  const dailyMap = new Map<string, { date: string; revenueKes: number; creatorEarningsKes: number; paymentsCount: number }>();
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
    dailyMap.set(d, { date: d, revenueKes: 0, creatorEarningsKes: 0, paymentsCount: 0 });
  }
  const addDay = (isoLike: string | Date, field: "revenueKes" | "creatorEarningsKes", val: number, countInc = 0) => {
    const day = new Date(isoLike).toISOString().slice(0, 10);
    const bucket = dailyMap.get(day);
    if (bucket) {
      bucket[field] += val;
      bucket.paymentsCount += countInc;
    }
  };
  for (const p of paymentRows) {
    if (p.currency === "KES") addDay(p.createdAt, "revenueKes", Number(p.amount), 1);
    else addDay(p.createdAt, "revenueKes", Number(p.amount) * 130, 1);
  }
  for (const gp of guestPaymentRows) {
    addDay(gp.createdAt, "revenueKes", Number(gp.amount), 1);
  }
  for (const ce of creatorEarningRows) {
    addDay(ce.createdAt, "creatorEarningsKes", Number(ce.amount), 0);
  }

  const supportThreads = await db.queryAll<{
    userId: number;
    displayName: string;
    email: string;
    role: string;
    creatorEnabled: number;
    escortEnabled: number;
    latestCategory: string;
    latestMessage: string;
    latestSenderRole: string;
    latestStatus: string;
    latestAt: string;
    messageCount: number;
  }>(
    `SELECT
      u.id AS "userId",
      u.display_name AS "displayName",
      u.email,
      u.role,
      COALESCE(p.creator_enabled, 0) AS "creatorEnabled",
      COALESCE(p.escort_enabled, 0) AS "escortEnabled",
      (SELECT sm.category FROM support_messages sm WHERE sm.user_id = u.id ORDER BY sm.id DESC LIMIT 1) AS "latestCategory",
      (SELECT sm.body FROM support_messages sm WHERE sm.user_id = u.id ORDER BY sm.id DESC LIMIT 1) AS "latestMessage",
      (SELECT sm.sender_role FROM support_messages sm WHERE sm.user_id = u.id ORDER BY sm.id DESC LIMIT 1) AS "latestSenderRole",
      (SELECT sm.status FROM support_messages sm WHERE sm.user_id = u.id ORDER BY sm.id DESC LIMIT 1) AS "latestStatus",
      (SELECT sm.created_at FROM support_messages sm WHERE sm.user_id = u.id ORDER BY sm.id DESC LIMIT 1) AS "latestAt",
      (SELECT COUNT(*) FROM support_messages sm WHERE sm.user_id = u.id) AS "messageCount"
    FROM users u
    LEFT JOIN creator_profiles p ON p.user_id = u.id
    WHERE EXISTS (SELECT 1 FROM support_messages sm WHERE sm.user_id = u.id)`,
  );

  supportThreads.sort((a, b) => {
    const aOpen = a.latestStatus === "open" ? 0 : 1;
    const bOpen = b.latestStatus === "open" ? 0 : 1;
    if (aOpen !== bOpen) return aOpen - bOpen;
    return String(b.latestAt).localeCompare(String(a.latestAt));
  });

  return NextResponse.json({
    reports,
    users,
    content,
    conversations,
    creatorLedger,
    supportThreads,
    finance: {
      grossRevenueKes,
      grossRevenueUsd,
      creatorEarnedPendingKes,
      creatorEarnedPaidKes,
      companionEarnedPendingUsd,
      companionEarnedPaidUsd,
      totalSuccessfulPayments: paymentRows.length + guestPaymentRows.length,
      revenueByPurpose: Array.from(purposeMap.values()).sort((a, b) => b.amountKes - a.amountKes),
      dailySeries: Array.from(dailyMap.values()),
    },
  });
}
