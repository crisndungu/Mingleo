"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Eye, LockKeyhole, MessageCircle } from "lucide-react";

export default function EscortDetailsAccess({
  escortId,
  unlocked,
}: {
  escortId: number;
  unlocked: boolean;
}) {
  const [contact, setContact] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function payToUnlock() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/payments/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "escort_unlock", escortId }),
      });
      const result = (await response.json()) as { authorizationUrl?: string; error?: string };
      if (!response.ok || !result.authorizationUrl) {
        setError(result.error ?? "Details checkout could not be started.");
        return;
      }
      window.location.assign(result.authorizationUrl);
    } catch {
      setError("We couldn’t reach checkout. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function reveal() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/escorts/${escortId}/details`, { cache: "no-store" });
      const result = (await response.json()) as { contact?: string; error?: string };
      if (!response.ok || !result.contact) {
        setError(result.error ?? "Private details could not be loaded.");
        return;
      }
      setContact(result.contact);
    } catch {
      setError("We couldn’t load the private details.");
    } finally {
      setBusy(false);
    }
  }

  if (!unlocked) {
    return (
      <div className="escort-access-box">
        <p><LockKeyhole size={15} /> Private contact details and online chat unlock together for KES 300.</p>
        <button className="button button-coral" type="button" onClick={payToUnlock} disabled={busy}>
          {busy ? "Starting checkout…" : "Reveal details & unlock chat · KES 300"} <ArrowRight size={15} />
        </button>
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
    );
  }

  return (
    <div className="escort-access-box">
      {contact ? (
        <p className="escort-private-contact"><Eye size={15} /> {contact}</p>
      ) : (
        <div className="escort-unlocked-actions">
          <button className="button button-dark" type="button" onClick={reveal} disabled={busy}>
            {busy ? "Loading…" : "Show phone number"} <Eye size={15} />
          </button>
          <Link className="button button-coral" href={`/inbox?person=${escortId}`}>
            Chat online <MessageCircle size={15} />
          </Link>
        </div>
      )}
      {contact && (
        <div className="escort-unlocked-actions" style={{ marginTop: 10 }}>
          <Link className="button button-coral" href={`/inbox?person=${escortId}`}>
            Chat online <MessageCircle size={15} />
          </Link>
        </div>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}
