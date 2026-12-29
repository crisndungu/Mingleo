"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, LogOut } from "lucide-react";

export default function ProductHeader() {
  const router = useRouter();
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    fetch("/api/auth/me")
      .then(async (response) => {
        const data = (await response.json()) as { user: unknown };
        setSignedIn(Boolean(data.user));
      })
      .catch(() => setSignedIn(false));
  }, []);

  return (
    <header className="product-header">
      <Link href="/" className="wordmark">
        <span className="wordmark-mark">M</span>mingleo<span className="wordmark-period">.</span>
      </Link>
      <nav className="product-header-actions" aria-label="Account navigation">
        <Link href="/discover"><ArrowLeft size={14} /> Discover</Link>
        <Link href="/creators">Creators</Link>
        {signedIn ? (
          <>
            <Link href="/inbox">Inbox</Link>
            <Link href="/dashboard">My space</Link>
            <Link href="/settings/profile">My profile</Link>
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
