"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowUpRight, Send } from "lucide-react";
import ProductHeader from "@/components/ProductHeader";
import CheckoutButton from "@/components/CheckoutButton";

type Person = { id: number; name: string; country: string; bio: string; interests: string; initials: string };
type Message = { id: number; senderId: number; body: string; createdAt: string };
type MessageResponse = {
  messages?: Message[];
  error?: string;
  conversationId?: number | null;
  memberCompleted?: boolean;
  companionCompleted?: boolean;
};

export default function InboxPage() {
  const [people, setPeople] = useState<Person[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [currentUserRole, setCurrentUserRole] = useState<"member" | "companion" | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [memberCompleted, setMemberCompleted] = useState(false);
  const [companionCompleted, setCompanionCompleted] = useState(false);
  const [completionNotice, setCompletionNotice] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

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
          `Conversation complete. $${data.companionEarningUsd ?? "2.00"} has been credited to companion earnings.`,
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
        <p className="product-lede">Conversations are between adults and intended to be friendly and platonic. Be kind, and keep personal details private until you feel comfortable.</p>
        {completionNotice && <div className="payment-alert">{completionNotice}</div>}
        <div className="chat-layout">
          <aside className="chat-list">
            <h2>People</h2>
            {people.map((item) => (
              <button className={`chat-contact ${item.id === selected ? "active" : ""}`} key={item.id} onClick={() => setSelected(item.id)}>
                <span className="chat-contact-avatar portrait-sage">{item.initials}</span>
                <span><span className="chat-contact-name">{item.name}</span><span className="chat-contact-preview">{item.bio || item.country}</span></span>
              </button>
            ))}
          </aside>
          <section className="chat-room">
            {person ? (
              <>
                <header className="chat-room-header">
                  <span className="chat-contact-avatar portrait-sage">{person.initials}</span>
                  <div><h2>{person.name}</h2><span>{person.country} · Companion</span></div>
                  <a href="#community-guidelines" className="text-link" style={{ marginLeft: "auto" }} aria-label="View safety information"><ArrowUpRight size={15} /></a>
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
                    {conversationId !== null && (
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
                  {!error && <Link className="text-link" href="/discover">Meet the community <ArrowUpRight size={14} /></Link>}
                </div>
              </div>
            )}
          </section>
        </div>
        <p id="community-guidelines" className="chat-warning">Never share passwords or payment details in chat. Mingleo is for friendly conversation, not crisis or professional counselling support.</p>
      </section>
    </main>
  );
}
