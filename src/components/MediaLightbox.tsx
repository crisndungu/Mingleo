"use client";

import { useEffect, useState } from "react";
import { X, ZoomIn, ZoomOut } from "lucide-react";

export default function MediaLightbox({
  url,
  mediaType,
  title,
  note,
  onClose,
}: {
  url: string;
  mediaType: string;
  title?: string;
  note?: string;
  onClose: () => void;
}) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [resolvedType, setResolvedType] = useState(mediaType);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let createdUrl: string | null = null;

    fetch(url, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          let message = `Media could not be loaded (HTTP ${res.status}).`;
          try {
            const data = (await res.json()) as { error?: string };
            if (data.error) message = data.error;
          } catch {
            // keep status fallback
          }
          throw new Error(message);
        }
        const contentType = res.headers.get("content-type") ?? mediaType;
        const blob = await res.blob();
        createdUrl = URL.createObjectURL(blob);
        if (!cancelled) {
          setResolvedType(contentType);
          setObjectUrl(createdUrl);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Media could not be loaded.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [url, mediaType]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const isVideo = resolvedType.startsWith("video/");

  return (
    <div
      className="creator-viewer"
      role="dialog"
      aria-modal="true"
      aria-label={title ?? "Media viewer"}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="creator-viewer-panel">
        <div className="creator-viewer-toolbar">
          <span className="creator-viewer-title">{title ?? "Media preview"}</span>
          <div className="creator-viewer-actions">
            {!isVideo && objectUrl && (
              <button
                type="button"
                className="creator-viewer-close"
                onClick={() => setZoomed((z) => !z)}
                title={zoomed ? "Fit to screen" : "Zoom in"}
              >
                {zoomed ? <ZoomOut size={14} /> : <ZoomIn size={14} />} {zoomed ? "Fit" : "Zoom"}
              </button>
            )}
            <button type="button" className="creator-viewer-close" onClick={onClose}>
              <X size={14} /> Close
            </button>
          </div>
        </div>

        <div className={`creator-viewer-stage ${zoomed ? "is-zoomed" : ""}`}>
          {loading ? (
            <p className="creator-viewer-status">Loading media…</p>
          ) : error ? (
            <p className="creator-viewer-error" role="alert">{error}</p>
          ) : objectUrl ? (
            isVideo ? (
              <video
                src={objectUrl}
                controls
                autoPlay
                playsInline
                controlsList="nodownload"
                disablePictureInPicture
              />
            ) : (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={objectUrl}
                alt={title ?? "Preview"}
                onClick={() => setZoomed((z) => !z)}
                style={{ cursor: zoomed ? "zoom-out" : "zoom-in" }}
              />
            )
          ) : null}
        </div>

        {note && <p>{note}</p>}
      </div>
    </div>
  );
}
