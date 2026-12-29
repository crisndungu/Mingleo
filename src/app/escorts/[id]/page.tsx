import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import ProductHeader from "@/components/ProductHeader";
import EscortDetailsAccess from "@/components/EscortDetailsAccess";
import VerifiedBadge from "@/components/VerifiedBadge";
import { getCurrentUser } from "@/lib/auth";
import db from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Verified Profile",
  robots: { index: false, follow: false },
};

export default async function EscortDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ unlocked?: string }>;
}) {
  const { id } = await params;
  const { unlocked: unlockedParam } = await searchParams;
  const escortId = Number(id);
  const user = await getCurrentUser();
  const profile = Number.isSafeInteger(escortId) && escortId > 0
    ? await db.queryOne<{
        id: number;
        name: string;
        bio: string;
        interests: string;
        city: string;
        profilePhotoKey: string | null;
      }>(
        `SELECT u.id, u.display_name AS name, u.bio, u.interests, p.city,
                p.profile_photo_key AS "profilePhotoKey"
         FROM creator_profiles p
         JOIN users u ON u.id = p.user_id
         JOIN payments fee ON fee.reference = p.escort_payment_reference AND fee.status = 'success'
         WHERE p.user_id = ? AND p.escort_enabled = 1
           AND p.verification_status = 'verified' AND p.profile_photo_key IS NOT NULL
           AND u.age_confirmed = 1 AND u.banned_at IS NULL`,
        [escortId],
      )
    : undefined;
  const isUnlocked = user
    ? Boolean(
        await db.queryOne(
          "SELECT 1 FROM escort_unlocks WHERE escort_id = ? AND viewer_id = ?",
          [escortId, user.id],
        ),
      )
    : false;
  const initials = profile?.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();

  return (
    <main className="product-page">
      <ProductHeader />
      <section className="product-content escort-detail-content">
        <Link href="/escorts" className="text-link"><ArrowLeft size={14} /> Back to escorts</Link>
        {!profile ? (
          <div className="empty-state">This verified profile is not available.</div>
        ) : !user || !user.age_confirmed || user.country !== "KE" ? (
          <div className="empty-state">Sign in with an adult account in Kenya to access this profile.</div>
        ) : (
          <article className="escort-detail-card">
            <div className="escort-detail-art">
              {profile.profilePhotoKey ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="escort-detail-photo" src={`/api/escorts/${profile.id}/photo`} alt={`${profile.name} profile portrait`} />
              ) : (
                <span className="person-portrait portrait-sage">{initials}</span>
              )}
              <span className="escort-verified"><VerifiedBadge showLabel label="Smile ID verified" /></span>
            </div>
            <div className="escort-detail-copy">
              <div className="product-kicker">{profile.city} · VERIFIED LISTING</div>
              <div className="person-name-line"><h1>{profile.name}</h1><VerifiedBadge /></div>
              <p>{profile.bio}</p>
              <div className="interest-list">
                {profile.interests.split(",").map((item) => item.trim()).filter(Boolean).map((item) => <span key={item}>{item}</span>)}
              </div>
              {unlockedParam === "1" && <div className="payment-alert">Payment verified. Your access is ready.</div>}
              <EscortDetailsAccess escortId={profile.id} unlocked={isUnlocked} />
              <p className="profile-note">Only independently verified adult listings appear here. Do not send money outside Mingleo.</p>
            </div>
          </article>
        )}
      </section>
    </main>
  );
}
