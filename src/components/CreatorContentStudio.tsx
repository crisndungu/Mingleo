"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Check, Eye, EyeOff, LockKeyhole, Pencil, Share2, Trash2, Upload, X } from "lucide-react";

type StudioItem = {
  id: number;
  creatorId: number;
  title: string;
  preview: string;
  priceKes: number;
  mediaType: string;
  isViewOnce: number;
  published: number;
  unlockCount?: number;
  createdAt: string;
};

export default function CreatorContentStudio({
  defaultPriceKes,
}: {
  defaultPriceKes?: number | null;
}) {
  const [enabled, setEnabled] = useState(false);
  const [items, setItems] = useState<StudioItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [activeMedia, setActiveMedia] = useState<{ id: number; url: string; type: string; title: string } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function refreshMine() {
    const refreshed = await fetch("/api/creator/content?mine=1", { cache: "no-store" });
    const contentResult = (await refreshed.json()) as { content?: StudioItem[]; error?: string };
    if (!refreshed.ok) throw new Error(contentResult.error ?? "Your posts could not be loaded.");
    setItems(contentResult.content ?? []);
  }

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [profileResponse, contentResponse] = await Promise.all([
          fetch("/api/profile/creator", { cache: "no-store" }),
          fetch("/api/creator/content?mine=1", { cache: "no-store" }),
        ]);
        const profileResult = (await profileResponse.json()) as {
          profile?: { creatorEnabled?: boolean } | null;
          error?: string;
        };
        if (!profileResponse.ok) throw new Error(profileResult.error ?? "Creator profile could not be loaded.");
        if (active) setEnabled(Boolean(profileResult.profile?.creatorEnabled));

        if (contentResponse.ok) {
          const contentResult = (await contentResponse.json()) as { content?: StudioItem[] };
          if (active) setItems(contentResult.content ?? []);
        } else if (profileResult.profile?.creatorEnabled) {
          const contentResult = (await contentResponse.json()) as { error?: string };
          throw new Error(contentResult.error ?? "Your posts could not be loaded.");
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Creator studio could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!activeMedia) return;
    return () => URL.revokeObjectURL(activeMedia.url);
  }, [activeMedia]);

  async function uploadContent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setError("");
    setNotice("");
    setUploading(true);
    try {
      const response = await fetch("/api/creator/content", {
        method: "POST",
        body: new FormData(form),
      });
      const result = (await response.json()) as { error?: string; published?: boolean };
      if (!response.ok) throw new Error(result.error ?? "Content could not be published.");
      form.reset();
      await refreshMine();
      setNotice(result.published ? "Your post is live and discoverable." : "Saved as hidden draft.");
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Content could not be published.");
    } finally {
      setUploading(false);
    }
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>, item: StudioItem) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusyId(item.id);
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch(`/api/creator/content/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.get("title"),
          preview: form.get("preview"),
          priceKes: Number(form.get("priceKes")),
          isViewOnce: form.get("isViewOnce") === "1",
          published: form.get("published") === "1",
        }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Post could not be updated.");
      await refreshMine();
      setEditingId(null);
      setNotice("Post updated.");
    } catch (editError) {
      setError(editError instanceof Error ? editError.message : "Post could not be updated.");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleVisibility(item: StudioItem) {
    setError("");
    setNotice("");
    setBusyId(item.id);
    try {
      const response = await fetch(`/api/creator/content/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ published: !item.published }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Visibility could not be updated.");
      await refreshMine();
      setNotice(item.published ? "Post hidden from discovery." : "Post is now live.");
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : "Visibility could not be updated.");
    } finally {
      setBusyId(null);
    }
  }

  async function deletePost(item: StudioItem) {
    setError("");
    setNotice("");
    setBusyId(item.id);
    try {
      const response = await fetch(`/api/creator/content/${item.id}`, { method: "DELETE" });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Post could not be deleted.");
      await refreshMine();
      setConfirmDeleteId(null);
      setNotice("Post deleted.");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Post could not be deleted.");
      setConfirmDeleteId(null);
    } finally {
      setBusyId(null);
    }
  }

  async function previewOwnMedia(item: StudioItem) {
    setError("");
    setBusyId(item.id);
    try {
      const response = await fetch(`/api/creator/content/${item.id}/view`, { cache: "no-store" });
      if (!response.ok) {
        const result = (await response.json()) as { error?: string };
        throw new Error(result.error ?? "Preview could not be loaded.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      setActiveMedia({ id: item.id, url, type: item.mediaType, title: item.title });
    } catch (previewError) {
      setError(previewError instanceof Error ? previewError.message : "Preview could not be loaded.");
    } finally {
      setBusyId(null);
    }
  }

  async function copyPostLink(item: StudioItem) {
    const shareUrl = `${window.location.origin}/creators/${item.creatorId}/posts/${item.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 2500);
    } catch {
      setNotice(`Share this link: ${shareUrl}`);
    }
  }

  if (loading) return <p className="loading-note">Loading creator studio…</p>;

  return (
    <section className="creator-studio">
      <div>
        <div className="product-kicker">CREATOR STUDIO</div>
        <h2>Manage posts & view-onces.</h2>
        <p>Set a custom KES price for every post or view-once drop. Files are encrypted at rest, and payout terms are disclosed in your creator agreement.</p>
      </div>
      {!enabled ? (
        <div className="empty-state">Enable your Creator profile above to publish content.</div>
      ) : (
        <>
          <form className="creator-upload-form" onSubmit={uploadContent}>
            <div className="creator-form-row">
              <label>
                Post title
                <input name="title" maxLength={80} placeholder="e.g. Golden hour set" required />
              </label>
              <label>
                Price for this post (KES)
                <input
                  name="priceKes"
                  type="number"
                  min={10}
                  max={100000}
                  step={1}
                  defaultValue={defaultPriceKes ?? 150}
                  required
                />
              </label>
            </div>
            <label>
              Short teaser preview
              <input name="preview" maxLength={240} placeholder="A short public description — no private media" />
            </label>
            <div className="creator-form-row">
              <label>
                Unlock style
                <select name="isViewOnce" defaultValue="1">
                  <option value="1">View-once drop (disappears after 1 view)</option>
                  <option value="0">Paid post (buyers can re-open)</option>
                </select>
              </label>
              <label>
                Visibility
                <select name="published" defaultValue="1">
                  <option value="1">Publish immediately</option>
                  <option value="0">Save hidden (draft)</option>
                </select>
              </label>
            </div>
            <label>
              Image or video (up to 25 MB)
              <input name="file" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" required />
            </label>
            <button className="button button-dark" type="submit" disabled={uploading}>
              <Upload size={15} /> {uploading ? "Uploading securely…" : "Upload post"}
            </button>
          </form>
          <p className="creator-studio-note">One-time views cannot prevent screenshots or screen recording. Only upload content you have the right to share.</p>

          <div className="studio-list-header">
            <h3>Your uploads ({items.length})</h3>
          </div>
          {items.length === 0 ? (
            <div className="empty-state">You haven’t uploaded any posts or view-onces yet.</div>
          ) : (
            <ul className="studio-cards">
              {items.map((item) => {
                const isEditing = editingId === item.id;
                const isConfirmingDelete = confirmDeleteId === item.id;
                const unlocks = item.unlockCount ?? 0;
                return (
                  <li className="studio-card" key={item.id}>
                    {isEditing ? (
                      <form className="studio-edit-form" onSubmit={(event) => void saveEdit(event, item)}>
                        <div className="creator-form-row">
                          <label>
                            Title
                            <input name="title" defaultValue={item.title} maxLength={80} required />
                          </label>
                          <label>
                            Price (KES)
                            <input
                              name="priceKes"
                              type="number"
                              min={10}
                              max={100000}
                              step={1}
                              defaultValue={item.priceKes}
                              required
                            />
                          </label>
                        </div>
                        <label>
                          Teaser preview
                          <input name="preview" defaultValue={item.preview} maxLength={240} />
                        </label>
                        <div className="creator-form-row">
                          <label>
                            Unlock style
                            <select name="isViewOnce" defaultValue={String(item.isViewOnce)}>
                              <option value="1">View-once drop</option>
                              <option value="0">Paid post (keep unlocked)</option>
                            </select>
                          </label>
                          <label>
                            Visibility
                            <select name="published" defaultValue={String(item.published)}>
                              <option value="1">Published (live)</option>
                              <option value="0">Hidden</option>
                            </select>
                          </label>
                        </div>
                        <div className="studio-card-actions">
                          <button type="submit" className="button button-small button-coral" disabled={busyId === item.id}>
                            <Check size={13} /> {busyId === item.id ? "Saving…" : "Save"}
                          </button>
                          <button type="button" className="profile-chip-btn" onClick={() => setEditingId(null)}>
                            <X size={13} /> Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <div className="studio-card-top">
                          <div className="studio-badges">
                            <span className="profile-badge profile-badge-muted">
                              {item.mediaType.startsWith("video/") ? "VIDEO" : "PHOTO"}
                            </span>
                            <span className="profile-badge">
                              {item.isViewOnce ? "VIEW ONCE" : "PAID POST"}
                            </span>
                            <span className={`profile-badge ${item.published ? "profile-badge-ok" : "profile-badge-warn"}`}>
                              {item.published ? "Live" : "Hidden"}
                            </span>
                          </div>
                          <strong className="studio-price">KES {item.priceKes.toLocaleString()}</strong>
                        </div>
                        <h4>{item.title}</h4>
                        {item.preview && <p className="studio-preview-text">{item.preview}</p>}
                        <p className="studio-meta">
                          {unlocks} unlock{unlocks === 1 ? "" : "s"}
                        </p>
                        <div className="studio-card-actions">
                          <button
                            type="button"
                            className="profile-chip-btn"
                            onClick={() => void copyPostLink(item)}
                          >
                            {copiedId === item.id ? <><Check size={13} /> Link copied</> : <><Share2 size={13} /> Copy share link</>}
                          </button>
                          <button
                            type="button"
                            className="profile-chip-btn"
                            disabled={busyId === item.id}
                            onClick={() => void previewOwnMedia(item)}
                          >
                            <Eye size={13} /> View
                          </button>
                          <button
                            type="button"
                            className="profile-chip-btn"
                            disabled={busyId === item.id}
                            onClick={() => { setConfirmDeleteId(null); setEditingId(item.id); }}
                          >
                            <Pencil size={13} /> Edit
                          </button>
                          <button
                            type="button"
                            className="profile-chip-btn"
                            disabled={busyId === item.id}
                            onClick={() => void toggleVisibility(item)}
                          >
                            {item.published ? <><EyeOff size={13} /> Hide</> : <><LockKeyhole size={13} /> Publish</>}
                          </button>
                          {!isConfirmingDelete ? (
                            <button
                              type="button"
                              className="profile-chip-btn profile-chip-danger"
                              disabled={busyId === item.id}
                              onClick={() => setConfirmDeleteId(item.id)}
                            >
                              <Trash2 size={13} /> Delete
                            </button>
                          ) : (
                            <div className="inline-confirm">
                              <button
                                type="button"
                                className="profile-chip-btn profile-chip-danger-solid"
                                disabled={busyId === item.id}
                                onClick={() => void deletePost(item)}
                              >
                                Confirm delete
                              </button>
                              <button
                                type="button"
                                className="profile-chip-btn"
                                disabled={busyId === item.id}
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="payout-message" role="status">{notice}</p>}
      {activeMedia && (
        <div
          className="creator-viewer"
          role="dialog"
          aria-modal="true"
          aria-label={`Preview: ${activeMedia.title}`}
          onMouseDown={(event) => { if (event.target === event.currentTarget) setActiveMedia(null); }}
        >
          <div className="creator-viewer-panel">
            <button className="creator-viewer-close" onClick={() => setActiveMedia(null)}>Close preview</button>
            {activeMedia.type.startsWith("image/") ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={activeMedia.url} alt={activeMedia.title} />
            ) : (
              <video src={activeMedia.url} controls autoPlay controlsList="nodownload" />
            )}
            <p>Owner preview — {activeMedia.title}. Viewing here does not affect buyer unlocks.</p>
          </div>
        </div>
      )}
    </section>
  );
}
