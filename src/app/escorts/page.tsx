import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import ProductHeader from "@/components/ProductHeader";
import VerifiedBadge from "@/components/VerifiedBadge";
import { getCurrentUser } from "@/lib/auth";
import db from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Adult Discovery",
  robots: { index: false, follow: false },
};

type EscortProfile = {
  id: number;
  name: string;
  bio: string;
  interests: string;
  city: string;
};

export default async function EscortsPage() {
  const user = await getCurrentUser();
  const profiles = db.prepare(
    `SELECT u.id, u.display_name AS name, u.bio, u.interests, p.city
     FROM creator_profiles p
     JOIN users u ON u.id = p.user_id
     JOIN payments fee ON fee.reference = p.escort_payment_reference AND fee.status = 'success'
     WHERE p.escort_enabled = 1 AND p.verification_status = 'verified'
       AND p.profile_photo_key IS NOT NULL
       AND u.age_confirmed = 1
       AND u.banned_at IS NULL
     ORDER BY p.created_at DESC`,
  ).all() as EscortProfile[];

  return (
    <main className="product-page">
      <ProductHeader />
      <section className="product-content">
        <div className="product-kicker">ADULTS 18+ · VERIFIED PROFILES</div>
        <h1>Discover <em>escorts.</em></h1>
        <p className="product-lede">Only verified adult profiles are listed. Contact details remain private until you choose to unlock them for KES 300.</p>
        {!user || !user.age_confirmed ? (
          <div className="empty-state">Sign in and confirm you’re 18+ to view adult profiles. <Link href="/" className="text-link">Join or sign in <ArrowRight size={14} /></Link></div>
        ) : user.country !== "KE" ? (
          <div className="empty-state">Escort discovery is available in Kenya.</div>
        ) : profiles.length ? (
          <div className="discover-grid escort-grid">
            {profiles.map((profile, index) => {
              const color = ["rose", "gold", "sage", "blue"][index % 4];
              return (
                <article className="discover-card escort-card" key={profile.id}>
                  <div className={`person-art person-art-${color}`}>
                    <span className="person-art-number">{profile.city}</span>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className="escort-profile-photo" src={`/api/escorts/${profile.id}/photo`} alt={`${profile.name} profile portrait`} />
                    <span className="escort-verified"><VerifiedBadge showLabel label="Verified" /></span>
                  </div>
                  <div className="person-details">
                    <div className="person-name-line"><h3>{profile.name}</h3><VerifiedBadge /></div>
                    <p>{profile.bio}</p>
                    <div className="interest-list">
                      {profile.interests.split(",").map((item) => item.trim()).filter(Boolean).map((item) => <span key={item}>{item}</span>)}
                    </div>
                    <Link className="person-message" href={`/escorts/${profile.id}`}>
                      View private profile <ArrowRight size={15} />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="empty-state">
            <ShieldCheck size={19} />
            <p>Verified profiles will appear here after the independent verification process is configured and completed.</p>
            <Link href="/settings/profile" className="text-link">Create an escort profile <ArrowRight size={14} /></Link>
          </div>
        )}
        <p className="profile-note"><span>✳</span> Never pay outside Mingleo to unlock contact details. Do not share private information before you choose.</p>
      </section>
    </main>
  );
}
