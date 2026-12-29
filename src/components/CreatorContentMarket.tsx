"use client";

import { useEffect, useState } from "react";
import { Eye, LockKeyhole, Play, Sparkles } from "lucide-react";

type CreatorItem = {
  id: number;
  creatorId: number;
  creatorName: string;
  title: string;
  preview: string;
  priceKes: number;
  mediaType: string;
  unlockId: number | null;
  viewedAt: string | null;
};

export default function CreatorContentMarket() {
  const [items, setItems] = useState<CreatorItem[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [activeMedia, setActiveMedia] = useState<{ id: number; url: string; type: string } | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/creator/content")
      .then(async (response) => {
        const result = (await response.json()) as { content?: CreatorItem[]; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Creator content could not be loaded.");
        if (active) setItems(result.content ?? []);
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
  }, []);

  useEffect(() => {
    if (!activeMedia) return;
    return () => URL.revokeObjectURL(activeMedia.url);
  }, [activeMedia]);

  async function refreshItems() {
    const response = await fetch("/api/creator/content");
    const result = (await response.json()) as { content?: CreatorItem[]; error?: string };
    if (!response.ok) throw new Error(result.error ?? "Creator content could not be refreshed.");
    setItems(result.content ?? []);
  }

  async function unlock(item: CreatorItem) {
    setError("");
    setBusyId(item.id);
    try {
      const response = await fetch("/api/payments/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "creator_content", contentId: item.id }),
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

  if (loading) return <p>Loading creator content…</p>;

  return (
    <div className="creator-market">
      {error && <p className="form-error" role="alert">{error}</p>}
      {items.length === 0 ? (
        <div className="empty-state">No creator content is available yet. Check back soon.</div>
      ) : (
        <div className="creator-market-grid">
          {items.map((item) => {
            const unlocked = item.unlockId !== null;
            const viewed = Boolean(item.viewedAt);
            return (
              <article className="creator-market-card" key={item.id}>
                <div className="creator-market-art"><Sparkles size={25} /></div>
                <div className="creator-market-copy">
                  <p className="product-kicker">{item.creatorName} · VIEW ONCE</p>
                  <h2>{item.title}</h2>
                  {item.preview && <p>{item.preview}</p>}
                  <div className="creator-market-actions">
                    <span>KES {item.priceKes.toLocaleString()}</span>
                    {!unlocked ? (
                      <button className="button button-dark button-small" disabled={busyId === item.id} onClick={() => void unlock(item)}>
                        <LockKeyhole size={13} /> {busyId === item.id ? "Opening checkout…" : "Unlock"}
                      </button>
                    ) : viewed ? (
                      <span className="creator-viewed"><Eye size={14} /> Viewed</span>
                    ) : (
                      <button className="button button-coral button-small" disabled={busyId === item.id} onClick={() => void viewOnce(item)}>
                        <Play size={13} /> {busyId === item.id ? "Opening…" : "View once"}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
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
            <p>This one-time view has been used. Screenshots or recording may still be possible.</p>
          </div>
        </div>
      )}
    </div>
  );
}
