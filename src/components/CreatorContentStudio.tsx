"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Upload } from "lucide-react";

type StudioItem = { id: number; title: string; priceKes: number; createdAt: string };

export default function CreatorContentStudio() {
  const [enabled, setEnabled] = useState(false);
  const [items, setItems] = useState<StudioItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [profileResponse, contentResponse] = await Promise.all([
          fetch("/api/profile/creator"),
          fetch("/api/creator/content?mine=1"),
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
          throw new Error(contentResult.error ?? "Your content could not be loaded.");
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
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Content could not be published.");
      form.reset();
      const refreshed = await fetch("/api/creator/content?mine=1");
      const contentResult = (await refreshed.json()) as { content?: StudioItem[]; error?: string };
      if (!refreshed.ok) throw new Error(contentResult.error ?? "Published content could not be loaded.");
      setItems(contentResult.content ?? []);
      setNotice("Your view-once content is published.");
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Content could not be published.");
    } finally {
      setUploading(false);
    }
  }

  if (loading) return <p>Loading creator studio…</p>;

  return (
    <section className="creator-studio">
      <div>
        <div className="product-kicker">CREATOR STUDIO</div>
        <h2>Share a little something.</h2>
        <p>Upload private content for a one-time paid view. Files are encrypted at rest; Mingleo keeps 30% of each unlock.</p>
      </div>
      {!enabled ? (
        <div className="empty-state">Enable your Creator profile above to publish content.</div>
      ) : (
        <>
          <form className="creator-upload-form" onSubmit={uploadContent}>
            <label>
              Content title
              <input name="title" maxLength={80} required />
            </label>
            <label>
              Short preview
              <input name="preview" maxLength={240} placeholder="A short teaser, no private media" />
            </label>
            <label>
              Image or video (up to 25 MB)
              <input name="file" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" required />
            </label>
            <button className="button button-dark" type="submit" disabled={uploading}>
              <Upload size={15} /> {uploading ? "Uploading securely…" : "Publish view-once content"}
            </button>
          </form>
          <p className="creator-studio-note">One view cannot prevent screenshots or screen recording. Only upload content you have the right to share.</p>
          {items.length > 0 && (
            <ul className="creator-studio-list">
              {items.map((item) => <li key={item.id}><span>{item.title}</span><strong>KES {item.priceKes.toLocaleString()}</strong></li>)}
            </ul>
          )}
        </>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="payout-message" role="status">{notice}</p>}
    </section>
  );
}
