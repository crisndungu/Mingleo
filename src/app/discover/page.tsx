import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import ProductHeader from "@/components/ProductHeader";
import VerifiedBadge from "@/components/VerifiedBadge";
import { getCurrentUser } from "@/lib/auth";
import { getDiscoverableCreators, getInitials } from "@/lib/creators";
import { companions as sampleProfiles, openCountries } from "@/lib/data";
import db from "@/lib/db";
import SignupGuide from "@/components/SignupGuide";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Discover Companions & Creators",
  description:
    "Discover thoughtful companions and active Kenyan creators on Mingleo. Browse profiles, connect for conversation, and explore creator posts.",
  alternates: { canonical: "/discover" },
  openGraph: {
    title: "Discover Companions & Creators | Mingleo",
    description:
      "Meet companions and creators who have posted on Mingleo across Kenya, USA, and Europe.",
    url: "/discover",
  },
};

type Companion = {
  id: number;
  name: string;
  country: string;
  bio: string;
  interests: string;
};

export default async function DiscoverPage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string }>;
}) {
  const user = await getCurrentUser();
  const { welcome } = await searchParams;
  const canBrowse =
    user &&
    (user.role === "companion"
      ? user.membership_active
      : (openCountries as readonly string[]).includes(user.country));
  const companions = db
    .prepare(
      `SELECT u.id, u.display_name AS name, u.country, u.bio, u.interests,
              CASE WHEN u.avatar_key IS NOT NULL THEN 1 ELSE 0 END AS hasAvatar,
              CASE WHEN p.verification_status = 'verified' THEN 1 ELSE 0 END AS smileVerified
       FROM users u
       LEFT JOIN creator_profiles p ON p.user_id = u.id
       WHERE u.role = 'companion' AND u.membership_active = 1
         AND u.membership_expires_at > CURRENT_TIMESTAMP
         AND u.banned_at IS NULL
       ORDER BY u.created_at DESC`,
    )
    .all() as (Companion & { hasAvatar: number; smileVerified: number })[];
  const creators = getDiscoverableCreators(6);

  return (
    <main className="product-page">
      <ProductHeader />
      <section className="product-content">
        <div className="product-kicker">A GOOD PLACE TO START</div>
        <h1>Meet the <em>community.</em></h1>
        <p className="product-lede">Browse thoughtful companions and creators who have posted on Mingleo. Each conversation costs USD 5; payout terms for companions and creators are disclosed in their agreements.</p>
        {user && welcome === "1" && <SignupGuide />}

        <div className="section-subhead section-subhead-spaced">
          <h2>Companions</h2>
        </div>
        {!user ? (
          <>
            <div className="empty-state">Sign in to message live companion profiles. <Link href="/" className="text-link">Join or sign in <ArrowRight size={14} /></Link></div>
            <div className="discover-grid">
              {sampleProfiles.map((person, index) => (
                <article className="discover-card" key={person.id}>
                  <div className={`person-art person-art-${person.color} person-art-photo`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      className="person-photo"
                      src={person.photo}
                      alt={`${person.name} from ${person.city}, ${person.country}`}
                      loading="lazy"
                    />
                    <span className="person-art-number person-photo-badge">0{index + 1}</span>
                    <span className="person-city person-photo-city">{person.city}, {person.country}</span>
                  </div>
                  <div className="person-details">
                    <div className="person-name-line"><h3>{person.name}, {person.age}</h3></div>
                    <p>{person.intro}</p>
                    <div className="interest-list">{person.interests.map((interest) => <span key={interest}>{interest}</span>)}</div>
                    <Link className="person-message" href="/">
                      Sign in to connect <ArrowRight size={15} />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
            <p className="profile-note"><span>✳</span> Illustrative preview profiles shown above. Live companion listings appear after signing in.</p>
          </>
        ) : !canBrowse ? (
          <div className="empty-state">
            {user.role === "companion"
              ? "Your companion membership is required to appear in discovery."
              : "Conversation checkout is not available for your country."}
            {user.role === "companion" && <Link href="/dashboard" className="text-link">Manage your membership <ArrowRight size={14} /></Link>}
          </div>
        ) : companions.length ? (
          <div className="discover-grid">
            {companions.map((person, index) => {
              const color = ["rose", "gold", "sage", "blue"][index % 4];
              const interests = person.interests.split(",").map((interest) => interest.trim()).filter(Boolean);
              const initials = getInitials(person.name);
              return (
                <article className="discover-card" key={person.id}>
                  <div className={`person-art person-art-${color} ${person.hasAvatar ? "person-art-photo" : ""}`}>
                    {person.hasAvatar ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className="person-photo" src={`/api/users/${person.id}/avatar`} alt={`${person.name} profile photo`} loading="lazy" />
                    ) : (
                      <>
                        <span className={`person-portrait portrait-${color}`}>{initials}</span>
                        <span className="person-star">✳</span>
                      </>
                    )}
                    <span className={`person-art-number ${person.hasAvatar ? "person-photo-badge" : ""}`}>{person.country}</span>
                  </div>
                  <div className="person-details">
                    <div className="person-name-line"><h3>{person.name}</h3>{person.smileVerified === 1 && <VerifiedBadge />}</div>
                    <p>{person.bio}</p>
                    <div className="interest-list">{interests.map((interest) => <span key={interest}>{interest}</span>)}</div>
                    <Link className="person-message" href={`/inbox?person=${person.id}`}>
                      Start a conversation <ArrowRight size={15} />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <>
            <div className="empty-state">Our first live companion profiles are on their way. If you’re a good listener, <Link href="/#for-companions" className="text-link">join as a companion <ArrowRight size={14} /></Link>.</div>
            <div className="discover-grid">
              {sampleProfiles.map((person, index) => (
                <article className="discover-card" key={person.id}>
                  <div className={`person-art person-art-${person.color} person-art-photo`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      className="person-photo"
                      src={person.photo}
                      alt={`${person.name} from ${person.city}, ${person.country}`}
                      loading="lazy"
                    />
                    <span className="person-art-number person-photo-badge">0{index + 1}</span>
                    <span className="person-city person-photo-city">{person.city}, {person.country}</span>
                  </div>
                  <div className="person-details">
                    <div className="person-name-line"><h3>{person.name}, {person.age}</h3></div>
                    <p>{person.intro}</p>
                    <div className="interest-list">{person.interests.map((interest) => <span key={interest}>{interest}</span>)}</div>
                    <Link className="person-message" href="/#for-companions">
                      Join as a companion <ArrowRight size={15} />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
            <p className="profile-note"><span>✳</span> Illustrative preview profiles shown until live companions join.</p>
          </>
        )}

        <div className="section-subhead section-subhead-spaced">
          <h2>Creators who have posted</h2>
          <Link href="/creators" className="text-link">See all creators <ArrowRight size={14} /></Link>
        </div>
        {creators.length ? (
          <div className="discover-grid">
            {creators.map((creator, index) => {
              const color = ["sage", "rose", "blue", "gold"][index % 4];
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
                      <div className="interest-list">{creator.interests.map((interest) => <span key={interest}>{interest}</span>)}</div>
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
            No creators have published content yet. <Link href="/settings/profile" className="text-link">Set up a creator profile <ArrowRight size={14} /></Link>
          </div>
        )}

        <p className="profile-note"><span>✳</span> Adults 18+ only. Companions are independent adults and are not counsellors or emergency support.</p>
      </section>
    </main>
  );
}
