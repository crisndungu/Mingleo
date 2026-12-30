import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, Circle, Sparkles } from "lucide-react";
import ProductHeader from "@/components/ProductHeader";
import ProfileHeaderEditor from "@/components/ProfileHeaderEditor";
import CreatorProfileForm from "@/components/CreatorProfileForm";
import AdminSupportCard from "@/components/AdminSupportCard";
import { isAdminUser } from "@/lib/admin";
import { getCurrentUser } from "@/lib/auth";
import db from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My Profile",
  robots: { index: false, follow: false },
};

export default async function ProfileSettingsPage() {
  const user = await getCurrentUser();
  if (isAdminUser(user)) {
    redirect("/admin");
  }
  const extra = user
    ? await db.queryOne<{ avatarKey: string | null }>(
        'SELECT avatar_key AS "avatarKey" FROM users WHERE id = ?',
        [user.id],
      )
    : undefined;
  const creatorRow = user
    ? await db.queryOne<{
        creatorEnabled: number;
        escortEnabled: number;
        verificationStatus: string;
        publishedCount: number | string;
      }>(
        `SELECT p.creator_enabled AS "creatorEnabled",
                p.escort_enabled AS "escortEnabled",
                p.verification_status AS "verificationStatus",
                (SELECT COUNT(*) FROM creator_content c WHERE c.creator_id = p.user_id AND c.published = 1) AS "publishedCount"
         FROM creator_profiles p WHERE p.user_id = ?`,
        [user.id],
      )
    : undefined;

  const hasAvatar = Boolean(extra?.avatarKey);
  const publishedCount = Number(creatorRow?.publishedCount ?? 0);
  const creatorPublic = Boolean(creatorRow?.creatorEnabled && publishedCount > 0 && user?.age_confirmed);
  const checklist = user
    ? [
        { label: "Profile photo added", done: hasAvatar },
        { label: "Short bio written", done: user.bio.trim().length >= 20 },
        { label: "Interests listed", done: user.interests.trim().length > 0 },
        {
          label: "Creator post published",
          done: publishedCount > 0,
        },
        ...(creatorRow?.escortEnabled
          ? [{ label: "Escort profile verified", done: creatorRow.verificationStatus === "verified" }]
          : []),
      ]
    : [];

  return (
    <main className="product-page">
      <ProductHeader />
      <section className="product-content profile-settings-content">
        <Link href="/dashboard" className="text-link"><ArrowLeft size={14} /> Back to my space</Link>
        <div className="product-kicker profile-settings-kicker"><Sparkles size={14} /> YOUR PROFILE HUB</div>
        <h1>Shape how you<br /><em>show up.</em></h1>

        {!user ? (
          <div className="empty-state">
            Sign in to view and edit your profile.{" "}
            <Link href="/" className="text-link">Join or sign in <ArrowRight size={14} /></Link>
          </div>
        ) : (
          <div className="profile-hub-layout">
            <div className="profile-hub-main">
              <ProfileHeaderEditor
                initial={{
                  id: user.id,
                  displayName: user.display_name,
                  email: user.email,
                  country: user.country,
                  role: user.role,
                  gender: user.gender ?? "unspecified",
                  bio: user.bio,
                  interests: user.interests,
                  ageConfirmed: Boolean(user.age_confirmed),
                  membershipActive: Boolean(user.membership_active),
                  hasAvatar,
                  avatarKey: extra?.avatarKey ?? null,
                  creatorPublic,
                  smileVerified: creatorRow?.verificationStatus === "verified",
                }}
              />

              {user.age_confirmed ? (
                <div className="profile-settings-card">
                  <CreatorProfileForm />
                </div>
              ) : (
                <div className="empty-state">
                  Adult confirmation (18+) is required to enable creator or escort features.
                </div>
              )}

              <AdminSupportCard />
            </div>

            <aside className="profile-hub-sidebar">
              <div className="profile-side-card">
                <div className="product-kicker">PROFILE CHECKLIST</div>
                <h3>Stand out cleanly</h3>
                <ul className="profile-checklist">
                  {checklist.map((item) => (
                    <li key={item.label} className={item.done ? "is-done" : ""}>
                      {item.done ? <CheckCircle2 size={15} /> : <Circle size={15} />}
                      <span>{item.label}</span>
                    </li>
                  ))}
                </ul>
                <p className="profile-side-note">
                  Once you publish your first creator post, your public profile automatically appears on the home page, Discover, and Creators directory.
                </p>
              </div>
              <div className="profile-side-card">
                <div className="product-kicker">QUICK LINKS</div>
                <ul className="profile-side-links">
                  <li><Link href="/dashboard">Earnings & payouts <ArrowRight size={14} /></Link></li>
                  <li><Link href="/creators">Creators directory <ArrowRight size={14} /></Link></li>
                  <li><Link href="/discover">Discover community <ArrowRight size={14} /></Link></li>
                  <li><Link href="/inbox">Your inbox <ArrowRight size={14} /></Link></li>
                </ul>
              </div>
            </aside>
          </div>
        )}
      </section>
    </main>
  );
}
