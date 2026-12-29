import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Sparkles } from "lucide-react";
import ProductHeader from "@/components/ProductHeader";
import CreatorContentMarket from "@/components/CreatorContentMarket";
import VerifiedBadge from "@/components/VerifiedBadge";
import { getCurrentUser } from "@/lib/auth";
import { getDiscoverableCreators, getInitials } from "@/lib/creators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Discover Creators in Kenya",
  description:
    "Browse adult creators in Kenya who have published content on Mingleo. Ways to earn money online from home — all you need is a phone and a ring light.",
  alternates: { canonical: "/creators" },
  openGraph: {
    title: "Discover Creators in Kenya | Mingleo",
    description:
      "Meet active Kenyan creators sharing exclusive content on Mingleo. Create your profile and start earning online from home.",
    url: "/creators",
  },
};

export default async function CreatorsPage({
  searchParams,
}: {
  searchParams: Promise<{ unlocked?: string }>;
}) {
  const user = await getCurrentUser();
  const { unlocked } = await searchParams;
  const creators = await getDiscoverableCreators();
  const canUnlock = Boolean(user && user.age_confirmed && user.country === "KE");

  return (
    <main className="product-page">
      <ProductHeader />
      <section className="product-content">
        <Link href="/discover" className="text-link"><ArrowLeft size={14} /> Back to discover</Link>
        {unlocked === "1" && <div className="payment-alert">Your unlock is ready. Find it below to open your one-time view.</div>}
        <div className="product-kicker profile-settings-kicker"><Sparkles size={14} /> CREATORS ON MINGLEO</div>
        <h1>Made to be<br /><em>discovered.</em></h1>
        <p className="product-lede">Explore creators in Kenya who have published content. Ready to earn online from home? All you need is a phone and a ring light to get started — payout terms are disclosed in your creator agreement.</p>

        <div className="section-subhead">
          <h2>Active creators</h2>
          <Link href="/settings/profile" className="text-link">Start posting <ArrowRight size={14} /></Link>
        </div>

        {creators.length ? (
          <div className="discover-grid">
            {creators.map((creator, index) => {
              const color = ["rose", "gold", "sage", "blue"][index % 4];
              return (
                <article className="discover-card" key={creator.id}>
                  <div className={`person-art person-art-${color} ${creator.hasAvatar ? "person-art-photo" : ""}`}>
                    {creator.hasAvatar ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className="person-photo" src={`/api/users/${creator.id}/avatar`} alt={`${creator.name} profile photo`} loading="lazy" />
                    ) : (
                      <>
                        <span className={`person-portrait portrait-${color}`}>{getInitials(creator.name)}</span>
                        <span className="person-star">✳</span>
                      </>
                    )}
                    <span className={`person-art-number ${creator.hasAvatar ? "person-photo-badge" : ""}`}>{creator.city}</span>
                    <span className={`person-city ${creator.hasAvatar ? "person-photo-city" : ""}`}>
                      {creator.postCount} post{creator.postCount === 1 ? "" : "s"} · From KES {creator.startingPriceKes.toLocaleString()}
                    </span>
                  </div>
                  <div className="person-details">
                    <div className="person-name-line"><h3>{creator.name}</h3>{creator.smileVerified && <VerifiedBadge />}</div>
                    <p>{creator.bio || `Sharing content from ${creator.city}, Kenya.`}</p>
                    {creator.interests.length > 0 && (
                      <div className="interest-list">
                        {creator.interests.map((interest) => <span key={interest}>{interest}</span>)}
                      </div>
                    )}
                    <Link className="person-message" href={`/creators/${creator.id}`}>
                      View creator profile <ArrowRight size={15} />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="empty-state">
            No creators have published content yet. Have a phone and a ring light?{" "}
            <Link href="/settings/profile" className="text-link">Set up your creator profile <ArrowRight size={14} /></Link>
          </div>
        )}

        <div className="section-subhead section-subhead-spaced">
          <h2>Latest view-once drops</h2>
        </div>
        {!user ? (
          <div className="empty-state">
            Sign in and confirm you are an adult to unlock and view private creator content.{" "}
            <Link href="/" className="text-link">Join or sign in <ArrowRight size={14} /></Link>
          </div>
        ) : !user.age_confirmed ? (
          <div className="empty-state">Adult confirmation is required to unlock creator content.</div>
        ) : !canUnlock ? (
          <div className="empty-state">Creator content unlocks are currently available in Kenya.</div>
        ) : (
          <CreatorContentMarket />
        )}
      </section>
    </main>
  );
}
