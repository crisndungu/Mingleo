"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, LogOut } from "lucide-react";
import MingleoLogo from "@/components/MingleoLogo";

export default function ProductHeader() {
  const router = useRouter();
  const [signedIn, setSignedIn] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    fetch("/api/auth/me")
      .then(async (response) => {
        const data = (await response.json()) as { user: { isAdmin?: boolean } | null };
        setSignedIn(Boolean(data.user));
        setIsAdmin(Boolean(data.user?.isAdmin));
      })
      .catch(() => {
        setSignedIn(false);
        setIsAdmin(false);
      });
  }, []);

  return (
    <header className="product-header">
      <MingleoLogo />
      <nav className="product-header-actions" aria-label="Account navigation">
        {!isAdmin && <Link href="/discover"><ArrowLeft size={14} /> Discover</Link>}
        {!isAdmin && <Link href="/creators">Creators</Link>}
        {signedIn ? (
          <>
            {isAdmin ? (
              <Link href="/admin">Admin console</Link>
            ) : (
              <>
                <Link href="/inbox">Inbox</Link>
                <Link href="/dashboard">My space</Link>
                <Link href="/settings/profile">My profile</Link>
              </>
            )}
            <button
              className="sign-in"
              onClick={async () => {
                await fetch("/api/auth/logout", { method: "POST" });
                router.push("/");
              }}
            >
              <LogOut size={14} /> Sign out
            </button>
          </>
        ) : (
          <Link href="/" className="button button-small button-dark">Sign in</Link>
        )}
      </nav>
    </header>
  );
}
