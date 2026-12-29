import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Sparkles } from "lucide-react";
import ProductHeader from "@/components/ProductHeader";
import CreatorContentMarket from "@/components/CreatorContentMarket";
import VerifiedBadge from "@/components/VerifiedBadge";
import { getDiscoverableCreatorById, getInitials } from "@/lib/creators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const result = await getDiscoverableCreatorById(Number(id));
  if (!result) {
    return {
      title: "Creator Profile",
      robots: { index: false, follow: false },
    };
  }
  const { creator } = result;
  return {
    title: `${creator.name} — Creator in ${creator.city}`,
    description:
      creator.bio ||
      `Explore ${creator.postCount} published post${creator.postCount === 1 ? "" : "s"} from ${creator.name} in ${creator.city}, Kenya on Mingleo.`,
    alternates: { canonical: `/creators/${creator.id}` },
    openGraph: {
      title: `${creator.name} — Creator in ${creator.city} | Mingleo`,
      description:
        creator.bio ||
        `Discover ${creator.name}'s creator page on Mingleo. Starting from KES ${creator.startingPriceKes.toLocaleString()}.`,
      url: `/creators/${creator.id}`,
    },
  };
}

export default async function CreatorDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const creatorId = Number(id);
  const result = await getDiscoverableCreatorById(creatorId);
  if (!result) {
    notFound();
  }
  const { creator } = result;

  return (
    <main className="product-page">
      <ProductHeader />
      <section className="product-content escort-detail-content">
        <Link href="/creators" className="text-link"><ArrowLeft size={14} /> Back to creators</Link>

        <article className="creator-profile-hero">
          <div className={`creator-profile-art ${creator.hasAvatar ? "person-art-photo" : ""}`}>
            {creator.hasAvatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="person-photo" src={`/api/users/${creator.id}/avatar`} alt={`${creator.name} profile photo`} />
            ) : (
              <span className="person-portrait portrait-sage">{getInitials(creator.name)}</span>
            )}
            <span className={`person-city ${creator.hasAvatar ? "person-photo-city" : ""}`}>{creator.city}, {creator.country}</span>
          </div>
          <div className="creator-profile-copy">
            <div className="product-kicker"><Sparkles size={13} /> CREATOR · {creator.city.toUpperCase()}</div>
            <div className="person-name-line"><h1>{creator.name}</h1>{creator.smileVerified && <VerifiedBadge showLabel label="Smile ID verified" />}</div>
            <p>{creator.bio || `Content creator based in ${creator.city}, Kenya.`}</p>
            {creator.interests.length > 0 && (
              <div className="interest-list">
                {creator.interests.map((interest) => <span key={interest}>{interest}</span>)}
              </div>
            )}
            <p className="creator-profile-meta">
              {creator.postCount} published post{creator.postCount === 1 ? "" : "s"} · Starting from KES {creator.startingPriceKes.toLocaleString()}
            </p>
          </div>
        </article>

        <div className="section-subhead section-subhead-spaced">
          <h2>Published posts</h2>
        </div>

        <CreatorContentMarket creatorId={creator.id} />
      </section>
    </main>
  );
}
