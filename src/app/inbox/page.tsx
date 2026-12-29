"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowUpRight, Flag, Send, X } from "lucide-react";
import ProductHeader from "@/components/ProductHeader";
import CheckoutButton from "@/components/CheckoutButton";

type Person = {
  id: number;
  name: string;
  country: string;
  bio: string;
  interests: string;
  initials: string;
  kind?: "companion" | "escort";
};
type Message = { id: number; senderId: number; body: string; createdAt: string };
type MessageResponse = {
  messages?: Message[];
  error?: string;
  conversationId?: number | null;
  conversationKind?: "companion" | "escort";
  memberCompleted?: boolean;
  companionCompleted?: boolean;
};

const reportReasons = [
  "Harassment or abuse",
  "Asking for off-platform payment",
  "Sharing prohibited contact details",
  "Spam or scam",
  "Underage or safety concern",
  "Non-consensual or inappropriate content",
  "Other",
];

export default function InboxPage() {
  const [people, setPeople] = useState<Person[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [currentUserRole, setCurrentUserRole] = useState<"member" | "companion" | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [conversationKind, setConversationKind] = useState<"companion" | "escort">("companion");
  const [memberCompleted, setMemberCompleted] = useState(false);
  const [companionCompleted, setCompanionCompleted] = useState(false);
  const [completionNotice, setCompletionNotice] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const [reportError, setReportError] = useState("");
  const [reportSuccess, setReportSuccess] = useState("");
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    const requestedId = Number(new URLSearchParams(window.location.search).get("person"));
    Promise.all([
      fetch("/api/conversations").then(async (response) => ({
        response,
        data: (await response.json()) as { people?: Person[]; error?: string },
      })),
      fetch("/api/auth/me").then(async (response) =>
        (await response.json()) as { user: { id: number; role: "member" | "companion" } | null },
      ),
    ]).then(([contacts, session]) => {
      setCurrentUserId(session.user?.id ?? null);
      setCurrentUserRole(session.user?.role ?? null);
      if (!contacts.response.ok) {
        setError(contacts.data.error ?? "Sign in to see your conversations.");
        return;
      }
      const availablePeople = contacts.data.people ?? [];
      setPeople(availablePeople);
      const requestedPerson = availablePeople.find((person) => person.id === requestedId);
      setSelected(requestedPerson?.id ?? availablePeople[0]?.id ?? null);
    }).catch(() => setError("We couldn’t reach Mingleo. Check your connection and try again."));
  }, []);

  useEffect(() => {
    if (selected === null) return;
    let cancelled = false;
    async function refreshMessages() {
      try {
        const response = await fetch(`/api/messages?person=${selected}`);
        const data = (await response.json()) as MessageResponse;
        if (cancelled) return;
        if (response.ok) {
          setMessages(data.messages ?? []);
          setConversationId(data.conversationId ?? null);
          setConversationKind(data.conversationKind ?? "companion");
          setMemberCompleted(Boolean(data.memberCompleted));
          setCompanionCompleted(Boolean(data.companionCompleted));
          setError("");
        } else {
          setMessages([]);
          setConversationId(data.conversationId ?? null);
          setMemberCompleted(false);
          setCompanionCompleted(false);
          setError(data.error ?? "We couldn’t load your messages.");
        }
      } catch {
        if (!cancelled) setError("We couldn’t reach Mingleo. Check your connection and try again.");
      }
    }
    void refreshMessages();
    const timer = window.setInterval(() => void refreshMessages(), 6000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [selected]);

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!message.trim() || selected === null) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ personId: selected, message }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Your message could not be sent.");
        return;
      }
      setMessage("");
      const refreshed = await fetch(`/api/messages?person=${selected}`);
      const latest = (await refreshed.json()) as MessageResponse;
      if (!refreshed.ok) {
        setConversationId(latest.conversationId ?? null);
        setError(latest.error ?? "Your message was sent, but we couldn’t refresh the conversation.");
        return;
      }
      setMessages(latest.messages ?? []);
      setConversationId(latest.conversationId ?? null);
      setConversationKind(latest.conversationKind ?? "companion");
      setMemberCompleted(Boolean(latest.memberCompleted));
      setCompanionCompleted(Boolean(latest.companionCompleted));
    } catch {
      setError("We couldn’t reach Mingleo. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function completeConversation() {
    if (conversationId === null) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/conversations/${conversationId}/complete`, { method: "POST" });
      const data = (await response.json()) as {
        error?: string;
        completed?: boolean;
        companionEarningUsd?: string;
      };
      if (!response.ok) {
        setError(data.error ?? "We couldn’t complete this conversation.");
        return;
      }
      if (data.completed) {
        setCompletionNotice(
          "Conversation complete. Companion earnings have been recorded per the companion agreement.",
        );
        setConversationId(null);
        setError("Conversation complete. Start a new conversation when you’re ready.");
      } else {
        setCompletionNotice("You marked this conversation complete. It closes when the other person confirms.");
        if (currentUserRole === "member") setMemberCompleted(true);
        if (currentUserRole === "companion") setCompanionCompleted(true);
      }
    } catch {
      setError("We couldn’t reach Mingleo. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!person) return;
    setReportBusy(true);
    setReportError("");
    const formData = new FormData(event.currentTarget);
    formData.set("reportedUserId", String(person.id));
    if (conversationId !== null) {
      formData.set("conversationId", String(conversationId));
    }
    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        body: formData,
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setReportError(result.error ?? "Your report could not be submitted.");
        return;
      }
      setReportOpen(false);
      setReportSuccess("Your report and any attached screenshot have been sent to our moderation team.");
    } catch {
      setReportError("We couldn’t submit your report. Please try again.");
    } finally {
      setReportBusy(false);
    }
  }

  async function loadDemoChats() {
    setSeeding(true);
    setError("");
    try {
      const seedRes = await fetch("/api/demo/seed", { method: "POST" });
      const seedData = (await seedRes.json()) as { error?: string };
      if (!seedRes.ok) {
        setError(seedData.error ?? "Sample chats could not be loaded.");
        return;
      }
      const contacts = await fetch("/api/conversations");
      const data = (await contacts.json()) as { people?: Person[]; error?: string };
      if (contacts.ok) {
        const list = data.people ?? [];
        setPeople(list);
        setSelected(list[0]?.id ?? null);
      }
    } catch {
      setError("Sample chats could not be loaded.");
    } finally {
      setSeeding(false);
    }
  }

  const person = people.find((item) => item.id === selected);
  const needsMembership = error.includes("KES 299");
  const needsConversationPayment = error.includes("$5");
  const needsSignIn = error.includes("Sign in");
  const currentUserCompleted = currentUserRole === "member" ? memberCompleted : companionCompleted;
  const otherUserCompleted = currentUserRole === "member" ? companionCompleted : memberCompleted;

  return (
    <main className="product-page">
      <ProductHeader />
      <section className="product-content">
        <div className="product-kicker">A NOTE, A HELLO, A GOOD CHAT</div>
        <h1>Your <em>inbox.</em></h1>
        <p className="product-lede">Conversations are between adults. Be kind, and keep personal and payment details private.</p>
        {completionNotice && <div className="payment-alert">{completionNotice}</div>}
        {reportSuccess && <div className="payment-alert">{reportSuccess}</div>}
        <div className="chat-layout">
          <aside className="chat-list">
            <h2>People</h2>
            {people.map((item) => (
              <button className={`chat-contact ${item.id === selected ? "active" : ""}`} key={item.id} onClick={() => setSelected(item.id)}>
                <span className="chat-contact-avatar portrait-sage">{item.initials}</span>
                <span>
                  <span className="chat-contact-name">{item.name}</span>
                  <span className="chat-contact-preview">
                    {item.kind === "escort" ? "Unlocked chat" : item.bio || item.country}
                  </span>
                </span>
              </button>
            ))}
          </aside>
          <section className="chat-room">
            {person ? (
              <>
                <header className="chat-room-header">
                  <span className="chat-contact-avatar portrait-sage">{person.initials}</span>
                  <div>
                    <h2>{person.name}</h2>
                    <span>{person.country} · {person.kind === "escort" ? "Escort chat" : "Companion"}</span>
                  </div>
                  <div className="chat-header-actions">
                    <button
                      type="button"
                      className="profile-chip-btn profile-chip-danger"
                      onClick={() => { setReportError(""); setReportOpen(true); }}
                    >
                      <Flag size={12} /> Report
                    </button>
                    <a href="#community-guidelines" className="text-link" aria-label="View safety information"><ArrowUpRight size={15} /></a>
                  </div>
                </header>
                {needsMembership ? (
                  <div className="chat-messages"><div className="chat-empty">{error}<br /><CheckoutButton /></div></div>
                ) : needsConversationPayment ? (
                  <div className="chat-messages"><div className="chat-empty">{error}<br /><CheckoutButton personId={person.id} label="Pay $5 to start conversation" /></div></div>
                ) : needsSignIn ? (
                  <div className="chat-messages"><div className="chat-empty">{error}<br /><Link className="text-link" href="/">Sign in or create an account <ArrowUpRight size={14} /></Link></div></div>
                ) : (
                  <>
                    <div className="chat-messages" aria-live="polite">
                      {messages.length ? messages.map((item) => (
                        <div className={`chat-bubble ${item.senderId === currentUserId ? "mine" : ""}`} key={item.id}>{item.body}</div>
                      )) : <div className="chat-empty">{error || "A good conversation starts with a hello."}</div>}
                    </div>
                    {conversationId !== null && conversationKind !== "escort" && (
                      <div className="conversation-completion">
                        {currentUserCompleted
                          ? "You marked this conversation complete. Waiting for the other person."
                          : otherUserCompleted
                            ? "The other person marked this complete. Confirm to close the conversation."
                            : "When you’re ready to finish, mark this conversation complete."}
                        {!currentUserCompleted && <button type="button" onClick={completeConversation} disabled={busy}>{busy ? "Saving…" : "Mark complete"}</button>}
                      </div>
                    )}
                    {error && <p className="form-error" style={{ padding: "0 12px" }} role="alert">{error}</p>}
                    <form className="chat-compose" onSubmit={sendMessage}>
                      <input aria-label="Write a message" maxLength={1000} placeholder={`Say hello to ${person.name}…`} value={message} onChange={(event) => setMessage(event.target.value)} />
                      <button aria-label="Send message" disabled={busy || currentUserCompleted || otherUserCompleted}><Send size={16} /></button>
                    </form>
                  </>
                )}
              </>
            ) : (
              <div className="chat-messages">
                <div className="chat-empty">{error || "No conversations yet."}<br />
                  {needsMembership && <CheckoutButton />}
                  {needsSignIn && <Link className="text-link" href="/">Sign in or create an account <ArrowUpRight size={14} /></Link>}
                  {!error && (
                    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 10, marginTop: 12 }}>
                      <Link className="text-link" href="/discover">Meet the community <ArrowUpRight size={14} /></Link>
                      <button
                        type="button"
                        className="button button-small button-dark"
                        disabled={seeding}
                        onClick={() => void loadDemoChats()}
                      >
                        {seeding ? "Loading sample chats…" : "Load sample test chats"}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
        <p id="community-guidelines" className="chat-warning">Never share passwords or payment details in chat. Creators cannot share phone numbers unless also registered as an escort. Use the Report button to send screenshot proof to our moderation team.</p>
      </section>

      {reportOpen && person && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setReportOpen(false); }}
        >
          <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="report-title">
            <button className="modal-close" onClick={() => setReportOpen(false)} aria-label="Close"><X size={20} /></button>
            <div className="eyebrow"><span className="eyebrow-line" /> SAFETY REPORT</div>
            <h2 id="report-title">Report <em>{person.name}</em></h2>
            <p className="auth-subtitle">Share what happened and attach a screenshot if available. Admins review every report and can suspend offending accounts.</p>
            <form onSubmit={submitReport} className="auth-form">
              <label>
                Reason
                <select name="reason" required defaultValue={reportReasons[0]}>
                  {reportReasons.map((reason) => (
                    <option key={reason} value={reason}>{reason}</option>
                  ))}
                </select>
              </label>
              <label>
                Details
                <textarea
                  name="details"
                  rows={4}
                  minLength={10}
                  maxLength={1000}
                  placeholder="Explain what happened so our team can investigate…"
                  required
                />
              </label>
              <label>
                Screenshot / image proof (optional, JPEG/PNG/WebP up to 5 MB)
                <input name="evidence" type="file" accept="image/jpeg,image/png,image/webp" />
              </label>
              {reportError && <p className="form-error" role="alert">{reportError}</p>}
              <button className="button button-coral auth-submit" type="submit" disabled={reportBusy}>
                {reportBusy ? "Submitting…" : "Submit report"}
              </button>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
