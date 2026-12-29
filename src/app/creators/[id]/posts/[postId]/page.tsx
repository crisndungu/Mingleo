import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import ProductHeader from "@/components/ProductHeader";
import CreatorContentMarket from "@/components/CreatorContentMarket";
import VerifiedBadge from "@/components/VerifiedBadge";
import { getDiscoverableCreatorById } from "@/lib/creators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string; postId: string }>;
}): Promise<Metadata> {
  const { id, postId } = await params;
  const result = await getDiscoverableCreatorById(Number(id));
  const post = result?.posts.find((p) => p.id === Number(postId));
  if (!result || !post) {
    return { title: "Creator Post", robots: { index: false, follow: false } };
  }
  return {
    title: `${post.title} — ${result.creator.name}`,
    description:
      post.preview ||
      `Unlock "${post.title}" by ${result.creator.name} (${result.creator.city}, Kenya) for KES ${post.priceKes.toLocaleString()} on Mingleo.`,
    alternates: { canonical: `/creators/${result.creator.id}/posts/${post.id}` },
    openGraph: {
      title: `${post.title} — ${result.creator.name} | Mingleo`,
      description:
        post.preview ||
        `Unlock "${post.title}" by ${result.creator.name} for KES ${post.priceKes.toLocaleString()} on Mingleo.`,
      url: `/creators/${result.creator.id}/posts/${post.id}`,
    },
  };
}

export default async function SharedCreatorPostPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; postId: string }>;
  searchParams: Promise<{ unlocked?: string }>;
}) {
  const { id, postId } = await params;
  const { unlocked } = await searchParams;
  const result = await getDiscoverableCreatorById(Number(id));
  const post = result?.posts.find((p) => p.id === Number(postId));
  if (!result || !post) {
    notFound();
  }

  return (
    <main className="product-page">
      <ProductHeader />
      <section className="product-content escort-detail-content">
        <Link href={`/creators/${result.creator.id}`} className="text-link">
          <ArrowLeft size={14} /> More from {result.creator.name}
        </Link>
        {unlocked === "1" && (
          <div className="payment-alert" style={{ marginTop: 16 }}>
            Your unlock is ready. Click below to open your content.
          </div>
        )}
        <div className="product-kicker profile-settings-kicker">
          {result.creator.name}
          {result.creator.smileVerified && <VerifiedBadge />}
          <span>· {result.creator.city}</span>
        </div>
        <h1>{post.title}</h1>
        <p className="product-lede">
          {post.preview || `Exclusive ${post.mediaKind} post shared by ${result.creator.name} on Mingleo. No account required to unlock and view.`}
        </p>
        <CreatorContentMarket creatorId={result.creator.id} postId={post.id} />
      </section>
    </main>
  );
}
