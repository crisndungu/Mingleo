"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Check, Eye, LockKeyhole, Play, Share2, Sparkles, X } from "lucide-react";

type CreatorItem = {
  id: number;
  creatorId: number;
  creatorName: string;
  title: string;
  preview: string;
  priceKes: number;
  mediaType: string;
  isViewOnce?: number;
  unlockId: number | null;
  viewedAt: string | null;
  isOwner?: number;
};

type CategoryFilter = "all" | "photos" | "videos" | "view_once" | "paid_posts";

export default function CreatorContentMarket({
  creatorId,
  postId,
}: {
  creatorId?: number;
  postId?: number;
}) {
  const [items, setItems] = useState<CreatorItem[]>([]);
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [guestPromptItem, setGuestPromptItem] = useState<CreatorItem | null>(null);
  const [guestEmail, setGuestEmail] = useState("");
  const [activeMedia, setActiveMedia] = useState<{ id: number; url: string; type: string } | null>(null);

  const endpoint = postId
    ? `/api/creator/content?postId=${postId}`
    : creatorId
      ? `/api/creator/content?creatorId=${creatorId}`
      : "/api/creator/content";

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(endpoint).then(async (response) => {
        const result = (await response.json()) as { content?: CreatorItem[]; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Creator content could not be loaded.");
        return result.content ?? [];
      }),
      fetch("/api/auth/me")
        .then(async (r) => Boolean(((await r.json()) as { user: unknown }).user))
        .catch(() => false),
    ])
      .then(([content, isAuth]) => {
        if (active) {
          setItems(content);
          setSignedIn(isAuth);
        }
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Creator content could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [endpoint]);

  useEffect(() => {
    if (!activeMedia) return;
    return () => URL.revokeObjectURL(activeMedia.url);
  }, [activeMedia]);

  async function refreshItems() {
    const response = await fetch(endpoint);
    const result = (await response.json()) as { content?: CreatorItem[]; error?: string };
    if (!response.ok) throw new Error(result.error ?? "Creator content could not be refreshed.");
    setItems(result.content ?? []);
  }

  async function startUnlock(item: CreatorItem, emailForGuest?: string) {
    setError("");
    setBusyId(item.id);
    try {
      const response = await fetch("/api/payments/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "creator_content",
          contentId: item.id,
          ...(emailForGuest ? { guestEmail: emailForGuest } : {}),
        }),
      });
      const result = (await response.json()) as { authorizationUrl?: string; error?: string };
      if (!response.ok || !result.authorizationUrl) {
        throw new Error(result.error ?? "Secure checkout could not be started.");
      }
      window.location.assign(result.authorizationUrl);
    } catch (unlockError) {
      setError(unlockError instanceof Error ? unlockError.message : "Secure checkout could not be started.");
      setBusyId(null);
    }
  }

  function handleUnlockClick(item: CreatorItem) {
    if (signedIn) {
      void startUnlock(item);
    } else {
      setError("");
      setGuestPromptItem(item);
    }
  }

  async function submitGuestUnlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!guestPromptItem) return;
    await startUnlock(guestPromptItem, guestEmail);
  }

  async function viewOnce(item: CreatorItem) {
    setError("");
    setBusyId(item.id);
    try {
      const response = await fetch(`/api/creator/content/${item.id}/view`, { cache: "no-store" });
      if (!response.ok) {
        const result = (await response.json()) as { error?: string };
        throw new Error(result.error ?? "This content could not be opened.");
      }
      const media = await response.blob();
      const url = URL.createObjectURL(media);
      setActiveMedia({ id: item.id, url, type: item.mediaType });
      await refreshItems();
    } catch (viewError) {
      setError(viewError instanceof Error ? viewError.message : "This content could not be opened.");
    } finally {
      setBusyId(null);
    }
  }

  async function copyShareLink(item: CreatorItem) {
    const shareUrl = `${window.location.origin}/creators/${item.creatorId}/posts/${item.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 2500);
    } catch {
      setError(`Copy this link to share: ${shareUrl}`);
    }
  }

  if (loading) return <p className="loading-note">Loading creator content…</p>;

  const photoCount = items.filter((item) => item.mediaType.startsWith("image/")).length;
  const videoCount = items.filter((item) => item.mediaType.startsWith("video/")).length;
  const viewOnceCount = items.filter((item) => item.isViewOnce !== 0).length;
  const paidPostCount = items.filter((item) => item.isViewOnce === 0).length;

  const filteredItems = items.filter((item) => {
    if (category === "photos") return item.mediaType.startsWith("image/");
    if (category === "videos") return item.mediaType.startsWith("video/");
    if (category === "view_once") return item.isViewOnce !== 0;
    if (category === "paid_posts") return item.isViewOnce === 0;
    return true;
  });

  return (
    <div className="creator-market">
      {error && <p className="form-error" role="alert">{error}</p>}
      {!postId && items.length > 0 && (
        <div className="creator-category-tabs" role="tablist" aria-label="Content categories">
          <button
            type="button"
            role="tab"
            aria-selected={category === "all"}
            className={`creator-cat-tab ${category === "all" ? "is-active" : ""}`}
            onClick={() => setCategory("all")}
          >
            All ({items.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={category === "photos"}
            className={`creator-cat-tab ${category === "photos" ? "is-active" : ""}`}
            onClick={() => setCategory("photos")}
          >
            Photos ({photoCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={category === "videos"}
            className={`creator-cat-tab ${category === "videos" ? "is-active" : ""}`}
            onClick={() => setCategory("videos")}
          >
            Videos ({videoCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={category === "view_once"}
            className={`creator-cat-tab ${category === "view_once" ? "is-active" : ""}`}
            onClick={() => setCategory("view_once")}
          >
            View-once ({viewOnceCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={category === "paid_posts"}
            className={`creator-cat-tab ${category === "paid_posts" ? "is-active" : ""}`}
            onClick={() => setCategory("paid_posts")}
          >
            Paid posts ({paidPostCount})
          </button>
        </div>
      )}
      {filteredItems.length === 0 ? (
        <div className="empty-state">
          {items.length === 0 ? "No creator content is available yet. Check back soon." : "No posts in this category yet."}
        </div>
      ) : (
        <div className={postId ? "creator-single-grid" : "creator-market-grid"}>
          {filteredItems.map((item) => {
            const unlocked = item.unlockId !== null;
            const isViewOnce = item.isViewOnce !== 0;
            const viewed = isViewOnce && Boolean(item.viewedAt);
            const isOwner = Boolean(item.isOwner);
            return (
              <article className="creator-market-card" key={item.id}>
                <div className="creator-market-art">
                  <Sparkles size={25} />
                  <span className="creator-media-tag">{item.mediaType.startsWith("video/") ? "VIDEO" : "PHOTO"}</span>
                </div>
                <div className="creator-market-copy">
                  <p className="product-kicker">
                    {creatorId ? (
                      isViewOnce ? "VIEW ONCE" : "PAID POST"
                    ) : (
                      <Link href={`/creators/${item.creatorId}`} className="creator-inline-link">{item.creatorName}</Link>
                    )}
                    {!creatorId && (isViewOnce ? " · VIEW ONCE" : " · PAID POST")}
                  </p>
                  <h2>
                    <Link href={`/creators/${item.creatorId}/posts/${item.id}`}>{item.title}</Link>
                  </h2>
                  {item.preview && <p>{item.preview}</p>}
                  <div className="creator-market-actions">
                    <span>KES {item.priceKes.toLocaleString()}</span>
                    <div className="creator-action-group">
                      <button
                        type="button"
                        className="profile-chip-btn"
                        onClick={() => void copyShareLink(item)}
                        title="Share link"
                      >
                        {copiedId === item.id ? <><Check size={12} /> Copied</> : <><Share2 size={12} /> Share</>}
                      </button>
                      {isOwner ? (
                        <span className="creator-viewed">Your post</span>
                      ) : !unlocked ? (
                        <button
                          className="button button-dark button-small"
                          disabled={busyId === item.id}
                          onClick={() => handleUnlockClick(item)}
                        >
                          <LockKeyhole size={13} /> {busyId === item.id ? "Opening…" : "Unlock"}
                        </button>
                      ) : viewed ? (
                        <span className="creator-viewed"><Eye size={14} /> Viewed</span>
                      ) : (
                        <button
                          className="button button-coral button-small"
                          disabled={busyId === item.id}
                          onClick={() => void viewOnce(item)}
                        >
                          <Play size={13} /> {busyId === item.id ? "Opening…" : isViewOnce ? "View once" : "Open post"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {guestPromptItem && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setGuestPromptItem(null); }}
        >
          <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="guest-checkout-title">
            <button className="modal-close" onClick={() => setGuestPromptItem(null)} aria-label="Close"><X size={20} /></button>
            <div className="eyebrow"><span className="eyebrow-line" /> NO ACCOUNT REQUIRED</div>
            <h2 id="guest-checkout-title">Unlock <em>{guestPromptItem.title}</em></h2>
            <p className="auth-subtitle">
              Pay KES {guestPromptItem.priceKes.toLocaleString()} without creating an account. Enter your email for the IntaSend payment receipt.
            </p>
            <form onSubmit={submitGuestUnlock} className="auth-form">
              <label>
                Email for receipt
                <input
                  type="email"
                  required
                  placeholder="you@example.com"
                  value={guestEmail}
                  onChange={(event) => setGuestEmail(event.target.value)}
                />
              </label>
              {error && <p className="form-error" role="alert">{error}</p>}
              <button className="button button-coral auth-submit" type="submit" disabled={busyId === guestPromptItem.id}>
                {busyId === guestPromptItem.id ? "Starting checkout…" : `Pay KES ${guestPromptItem.priceKes.toLocaleString()}`}
              </button>
            </form>
            <p className="auth-terms">
              <LockKeyhole size={12} /> Checkout is handled securely by IntaSend. Want to chat with people too? <Link href="/" style={{ textDecoration: "underline" }}>Join Mingleo</Link>.
            </p>
          </section>
        </div>
      )}

      {activeMedia && (
        <div className="creator-viewer" role="dialog" aria-modal="true" aria-label="View-once creator content">
          <div className="creator-viewer-panel">
            <button className="creator-viewer-close" onClick={() => setActiveMedia(null)}>Close</button>
            {activeMedia.type.startsWith("image/") ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={activeMedia.url} alt="Unlocked creator content" />
            ) : (
              <video src={activeMedia.url} controls autoPlay controlsList="nodownload" disablePictureInPicture />
            )}
            <p>This view has been unlocked. Screenshots or recording may still be possible.</p>
          </div>
        </div>
      )}
    </div>
  );
}
