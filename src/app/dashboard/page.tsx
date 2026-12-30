import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Heart, MessageCircle, ShieldCheck } from "lucide-react";
import ProductHeader from "@/components/ProductHeader";
import CheckoutButton from "@/components/CheckoutButton";
import PayoutSetup from "@/components/PayoutSetup";
import { isAdminUser } from "@/lib/admin";
import { getCurrentUser } from "@/lib/auth";
import db from "@/lib/db";

export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "My Space",
  robots: { index: false, follow: false },
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ payment?: string }>;
}) {
  const user = await getCurrentUser();
  if (isAdminUser(user)) {
    redirect("/admin");
  }
  const { payment } = await searchParams;
  const messageCountRow = user
    ? await db.queryOne<{ count: number | string }>(
        `SELECT COUNT(*) AS count FROM messages m
         JOIN conversations c ON c.id = m.conversation_id
         WHERE c.${user.role === "member" ? "member_id" : "companion_id"} = ?`,
        [user.id],
      )
    : undefined;
  const messageCount = Number(messageCountRow?.count ?? 0);
  const earningsRow =
    user?.role === "companion"
      ? await db.queryOne<{
          pendingAmount: number | string;
          paidAmount: number | string;
          count: number | string;
        }>(
          `SELECT
             COALESCE(SUM(CASE WHEN status = 'pending' THEN amount ELSE 0 END), 0) AS "pendingAmount",
             COALESCE(SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END), 0) AS "paidAmount",
             COUNT(*) AS count
           FROM earnings WHERE companion_id = ?`,
          [user.id],
        )
      : null;
  const earnings = earningsRow
    ? {
        pendingAmount: Number(earningsRow.pendingAmount),
        paidAmount: Number(earningsRow.paidAmount),
        count: Number(earningsRow.count),
      }
    : null;
  const creatorEnabled = user
    ? Boolean(
        await db.queryOne(
          "SELECT 1 FROM creator_profiles WHERE user_id = ? AND creator_enabled = 1",
          [user.id],
        ),
      )
    : false;
  const creatorEarningsRow = user
    ? await db.queryOne<{
        pendingAmount: number | string;
        paidAmount: number | string;
        count: number | string;
      }>(
        `SELECT
           COALESCE(SUM(CASE WHEN status = 'pending' THEN amount ELSE 0 END), 0) AS "pendingAmount",
           COALESCE(SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END), 0) AS "paidAmount",
           COUNT(*) AS count
         FROM creator_earnings WHERE creator_id = ?`,
        [user.id],
      )
    : null;
  const creatorEarnings = creatorEarningsRow
    ? {
        pendingAmount: Number(creatorEarningsRow.pendingAmount),
        paidAmount: Number(creatorEarningsRow.paidAmount),
        count: Number(creatorEarningsRow.count),
      }
    : null;

  return (
    <main className="product-page">
      <ProductHeader />
      <section className="product-content">
        {payment === "success" && <div className="payment-alert">Your payment is verified. Welcome to the community!</div>}
        {payment === "failed" && <div className="payment-alert failed">We couldn’t confirm that payment. No membership was activated.</div>}
        <div className="product-kicker">YOUR MINGLEO SPACE</div>
        <h1>{user ? <>Welcome, <em>{user.display_name}.</em></> : <>A little space for<br /><em>good company.</em></>}</h1>
        <p className="product-lede">{user ? "Your Mingleo community, all in one place. Take a look around and make yourself at home." : "Sign in to see your community and conversations."}</p>
        {!user ? (
          <div className="dashboard-card" style={{ marginTop: 28 }}>
            <h2>Ready to join?</h2>
            <p>Return to the home page to create an account or sign in.</p>
            <Link className="button button-coral dashboard-button" href="/">Go to Mingleo <ArrowRight size={15} /></Link>
          </div>
        ) : (
          <div className="dashboard-grid">
            <article className="dashboard-card">
              <ShieldCheck size={22} color="#668263" />
              {user.role === "companion" ? (
                <>
                  <h2>Your companion profile</h2>
                  <div className="dashboard-stat">{user.membership_active ? "Active" : "KES 299"}</div>
                  <p>{user.membership_active
                    ? "Your six-month membership is active. You earn from each conversation after both people mark it complete, on terms outlined in your companion agreement."
                    : "Activate your six-month companion membership to be listed and accept conversations. Payout terms are disclosed in your companion agreement."}</p>
                  {!user.membership_active && (
                    <CheckoutButton
                      purpose="companion_membership"
                      label="Activate for six months"
                    />
                  )}
                  <Link className="button button-dark dashboard-button" href="/inbox">Open your inbox <ArrowRight size={15} /></Link>
                </>
              ) : (
                <>
                  <h2>Your seeker account</h2>
                  <div className="dashboard-stat">Ready</div>
                  <p>Choose a companion and pay $5 per conversation. Seekers do not receive chat earnings.</p>
                  <Link className="button button-dark dashboard-button" href="/discover">Explore people <ArrowRight size={15} /></Link>
                  <Link className="button button-paper dashboard-button" href="/creators">Explore creator content <ArrowRight size={15} /></Link>
                </>
              )}
            </article>
            <article className="dashboard-card">
              <MessageCircle size={22} color="#bd795c" />
              <h2>Your conversations</h2>
              <div className="dashboard-stat">{messageCount}</div>
              <p>{messageCount === 1 ? "Message sent" : "Messages sent"} · You can pick up where you left off.</p>
              <Link className="button button-dark dashboard-button" href="/inbox">Open your inbox <ArrowRight size={15} /></Link>
            </article>
            <article className="dashboard-card">
              <Heart size={22} color="#bd795c" />
              <h2>Your community role</h2>
              <p>{user.role === "companion" ? `${user.bio} ${user.interests ? `Interests: ${user.interests}.` : ""}` : "You joined to find good company. You can update your role from your profile settings."}</p>
              <Link className="button button-dark dashboard-button" href="/settings/profile">Manage creator or escort profile <ArrowRight size={15} /></Link>
            </article>
            <article className="dashboard-card">
              <div className="product-kicker">ACCOUNT DETAILS</div>
              <h2>{user.display_name}</h2>
              <p>{user.email}<br />Country: {user.country}</p>
            </article>
            {earnings && (
              <article className="dashboard-card">
                <div className="product-kicker">COMPANION EARNINGS</div>
                <h2>${(earnings.pendingAmount / 100).toFixed(2)} available</h2>
                <p>{earnings.count} completed conversation{earnings.count === 1 ? "" : "s"}. ${((earnings.paidAmount ?? 0) / 100).toFixed(2)} has been paid.</p>
                <p>Payouts are processed after your available balance reaches KES 1,500.</p>
                {user.country === "KE" && <PayoutSetup />}
              </article>
            )}
            {creatorEarnings && (creatorEnabled || creatorEarnings.count > 0) && (
              <article className="dashboard-card">
                <div className="product-kicker">CREATOR EARNINGS · KES</div>
                <h2>KES {creatorEarnings.pendingAmount.toLocaleString()} available</h2>
                <p>{creatorEarnings.count} paid unlock{creatorEarnings.count === 1 ? "" : "s"}. KES {creatorEarnings.paidAmount.toLocaleString()} has been paid. Earnings follow the terms disclosed in your creator agreement.</p>
                <p>Payouts are processed after your available balance reaches KES 1,500.</p>
                {user.country === "KE" && user.role !== "companion" && <PayoutSetup />}
              </article>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
