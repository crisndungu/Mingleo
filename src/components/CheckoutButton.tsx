"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";

export default function CheckoutButton({
  personId,
  label = "Activate membership",
  purpose,
}: {
  personId?: number;
  label?: string;
  purpose?: "companion_membership";
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function checkout() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/payments/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(personId === undefined ? { ...(purpose ? { purpose } : {}) } : { personId }),
      });
      const data = (await response.json()) as { authorizationUrl?: string; error?: string };
      if (!response.ok || !data.authorizationUrl) {
        setError(data.error ?? "Checkout could not be started. Please try again.");
        return;
      }
      window.location.assign(data.authorizationUrl);
    } catch {
      setError("We couldn’t reach checkout. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button className="button button-coral dashboard-button" onClick={checkout} disabled={busy}>
        {busy ? "One moment…" : label} <ArrowRight size={15} />
      </button>
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}
