import Link from "next/link";
import { ArrowLeft, Sparkles } from "lucide-react";
import ProductHeader from "@/components/ProductHeader";
import CreatorContentMarket from "@/components/CreatorContentMarket";
import { getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";

export default async function CreatorsPage({
  searchParams,
}: {
  searchParams: Promise<{ unlocked?: string }>;
}) {
  const user = await getCurrentUser();
  const { unlocked } = await searchParams;

  return (
    <main className="product-page">
      <ProductHeader />
      <section className="product-content">
        <Link href="/discover" className="text-link"><ArrowLeft size={14} /> Back to discover</Link>
        {unlocked === "1" && <div className="payment-alert">Your unlock is ready. Find it below to open your one-time view.</div>}
        <div className="product-kicker profile-settings-kicker"><Sparkles size={14} /> CREATOR CONTENT</div>
        <h1>Made to be<br /><em>experienced once.</em></h1>
        <p className="product-lede">Explore paid creator content from adult creators in Kenya. Each unlock gives one view; creators receive 70% of the listed price.</p>
        {!user ? (
          <div className="empty-state">Sign in and confirm you are an adult to browse creator content.</div>
        ) : !user.age_confirmed ? (
          <div className="empty-state">Adult confirmation is required to browse creator content.</div>
        ) : user.country !== "KE" ? (
          <div className="empty-state">Creator content is currently available in Kenya.</div>
        ) : (
          <CreatorContentMarket />
        )}
      </section>
    </main>
  );
}
