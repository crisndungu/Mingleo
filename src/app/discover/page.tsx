import Link from "next/link";
import { ArrowRight } from "lucide-react";
import ProductHeader from "@/components/ProductHeader";
import { getCurrentUser } from "@/lib/auth";
import db from "@/lib/db";
import SignupGuide from "@/components/SignupGuide";

export const dynamic = "force-dynamic";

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
      : ["KE", "NG", "US"].includes(user.country));
  const companions = db
    .prepare(
      `SELECT id, display_name AS name, country, bio, interests
       FROM users
       WHERE role = 'companion' AND membership_active = 1
         AND membership_expires_at > CURRENT_TIMESTAMP
       ORDER BY created_at DESC`,
    )
    .all() as Companion[];

  return (
    <main className="product-page">
      <ProductHeader />
      <section className="product-content">
        <div className="product-kicker">A GOOD PLACE TO START</div>
        <h1>Meet the <em>community.</em></h1>
        <p className="product-lede">Browse thoughtful companions. Each conversation costs USD 5; companions earn USD 2 when both people mark it complete.</p>
        {user && welcome === "1" && <SignupGuide />}
        {!user ? (
          <div className="empty-state">Sign in to see companion profiles. <Link href="/" className="text-link">Join or sign in <ArrowRight size={14} /></Link></div>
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
              const initials = person.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
              return (
                <article className="discover-card" key={person.id}>
                  <div className={`person-art person-art-${color}`}>
                    <span className="person-art-number">{person.country}</span>
                    <span className={`person-portrait portrait-${color}`}>{initials}</span>
                    <span className="person-star">✳</span>
                  </div>
                  <div className="person-details">
                    <div className="person-name-line"><h3>{person.name}</h3></div>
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
          <div className="empty-state">Our first companion profiles are on their way. If you’re a good listener, <Link href="/#for-companions" className="text-link">join as a companion <ArrowRight size={14} /></Link>.</div>
        )}
        <p className="profile-note"><span>✳</span> Adults 18+ only. Companions are independent adults and are not counsellors or emergency support.</p>
      </section>
    </main>
  );
}
