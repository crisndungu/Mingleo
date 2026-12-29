import Link from "next/link";
import { ArrowLeft, Sparkles } from "lucide-react";
import ProductHeader from "@/components/ProductHeader";
import CreatorProfileForm from "@/components/CreatorProfileForm";
import { getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";

export default async function ProfileSettingsPage() {
  const user = await getCurrentUser();

  return (
    <main className="product-page">
      <ProductHeader />
      <section className="product-content profile-settings-content">
        <Link href="/dashboard" className="text-link"><ArrowLeft size={14} /> Back to your space</Link>
        <div className="product-kicker profile-settings-kicker"><Sparkles size={14} /> YOUR PUBLIC PROFILE</div>
        <h1>Choose how to<br /><em>be discovered.</em></h1>
        {!user ? (
          <div className="empty-state">Sign in to manage profile options.</div>
        ) : !user.age_confirmed ? (
          <div className="empty-state">Adult confirmation is required to manage a creator or escort profile.</div>
        ) : (
          <>
            <p className="product-lede">You can choose creator, escort, or both. Private contact details are never shown on public profiles.</p>
            <div className="profile-settings-card">
              <CreatorProfileForm />
            </div>
          </>
        )}
      </section>
    </main>
  );
}
