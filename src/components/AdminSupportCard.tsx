"use client";

import { useEffect, useState, type FormEvent } from "react";
import { LifeBuoy, Send, ShieldCheck } from "lucide-react";

type SupportMessage = {
  id: number;
  category: string;
  senderRole: "user" | "admin";
  body: string;
  status: string;
  createdAt: string;
};

const TOPICS = [
  "Verification & Tick",
  "Payouts & Earnings",
  "Profile & Content",
  "Safety & Report",
  "General Help",
] as const;

export default function AdminSupportCard() {
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [category, setCategory] = useState<(typeof TOPICS)[number]>("Verification & Tick");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/support", { cache: "no-store" })
      .then(async (res) => {
        const text = await res.text();
        const data = text ? (JSON.parse(text) as { messages?: SupportMessage[]; error?: string }) : {};
        if (active && res.ok) {
          setMessages(data.messages ?? []);
        }
      })
      .catch(() => {
        // leave empty on initial load error
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    setSending(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, message: trimmed }),
      });
      const text = await res.text();
      const data = text ? (JSON.parse(text) as { messages?: SupportMessage[]; error?: string }) : {};
      if (!res.ok) {
        throw new Error(data.error ?? "Your message could not be sent.");
      }
      setMessages(data.messages ?? []);
      setDraft("");
      setNotice("Sent directly to the Mingleo admin desk.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach support.");
    } finally {
      setSending(false);
    }
  }

  const latestStatus = messages[messages.length - 1]?.status;

  return (
    <section className="profile-settings-card support-concierge-card">
      <div className="support-concierge-head">
        <div>
          <div className="product-kicker"><LifeBuoy size={13} /> ADMIN CONCIERGE & SUPPORT</div>
          <h2>Message the Mingleo admin</h2>
          <p className="support-concierge-sub">
            Need help with orange-tick verification, payouts, profile review, or reporting an issue? Send a direct note to the moderation team.
          </p>
        </div>
        {latestStatus && (
          <span
            className={`profile-badge ${
              latestStatus === "replied"
                ? "profile-badge-ok"
                : latestStatus === "resolved"
                  ? "profile-badge-muted"
                  : "profile-badge-warn"
            }`}
          >
            <ShieldCheck size={12} />{" "}
            {latestStatus === "replied"
              ? "Admin replied"
              : latestStatus === "resolved"
                ? "Resolved"
                : "Awaiting reply"}
          </span>
        )}
      </div>

      <div className="support-topic-pills" role="group" aria-label="Support topic">
        {TOPICS.map((topic) => (
          <button
            key={topic}
            type="button"
            className={`support-topic-pill ${category === topic ? "is-active" : ""}`}
            onClick={() => setCategory(topic)}
          >
            {topic}
          </button>
        ))}
      </div>

      <div className="support-thread-box" aria-live="polite">
        {loading ? (
          <p className="loading-note" style={{ margin: 0 }}>Loading your support thread…</p>
        ) : messages.length === 0 ? (
          <p className="support-thread-empty">
            No support messages yet. Pick a topic above and write to the admin team anytime.
          </p>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`support-msg ${msg.senderRole === "user" ? "is-mine" : "is-admin"}`}
            >
              <div className="support-msg-meta">
                <strong>{msg.senderRole === "admin" ? "Mingleo Admin" : "You"}</strong>
                <span>{msg.category} · {msg.createdAt}</span>
              </div>
              <p>{msg.body}</p>
            </div>
          ))
        )}
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="payout-message" role="status">{notice}</p>}

      <form className="support-compose" onSubmit={handleSubmit}>
        <textarea
          rows={2}
          maxLength={1000}
          placeholder={`Write to admin about ${category.toLowerCase()}…`}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="submit" className="button button-small button-dark" disabled={sending || !draft.trim()}>
          <Send size={14} /> {sending ? "Sending…" : "Send to admin"}
        </button>
      </form>
    </section>
  );
}
