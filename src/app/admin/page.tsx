import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import ProductHeader from "@/components/ProductHeader";
import AdminConsole from "@/components/AdminConsole";
import { getCurrentUser } from "@/lib/auth";
import { isAdminUser } from "@/lib/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin Moderation",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const user = await getCurrentUser();
  const allowed = isAdminUser(user);

  return (
    <main className="product-page">
      <ProductHeader />
      <section className="product-content">
        <Link href="/dashboard" className="text-link"><ArrowLeft size={14} /> Back to my space</Link>
        <div className="product-kicker profile-settings-kicker"><ShieldAlert size={14} /> ADMIN MODERATION</div>
        <h1>Safety &amp; <em>moderation.</em></h1>
        <p className="product-lede">Review chat reports with screenshot evidence, and suspend or restore user, creator, and escort accounts.</p>
        {!user ? (
          <div className="empty-state">
            You are not signed in on this server instance.{" "}
            <Link href="/" className="text-link">Sign in with your admin email</Link> to access moderation tools.
          </div>
        ) : !allowed ? (
          <div className="empty-state">
            Administrator access is required. Set <code>ADMIN_EMAILS</code> in your environment or mark an account with <code>is_admin = 1</code>.
          </div>
        ) : (
          <AdminConsole />
        )}
      </section>
    </main>
  );
}
