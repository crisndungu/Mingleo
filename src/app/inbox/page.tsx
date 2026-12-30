"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowUpRight, Flag, ImagePlus, Reply, RotateCcw, Send, X } from "lucide-react";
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
type Message = {
  id: number;
  senderId: number;
  body: string;
  replyToId?: number | null;
  replyToSnippet?: string | null;
  imageKey?: string | null;
  createdAt: string;
};
type BotMessage = {
  id: number;
  senderRole: "user" | "bot";
  body: string;
  replyToId?: number | null;
  replyToSnippet?: string | null;
  imageKey?: string | null;
  createdAt: string;
};
type MessageResponse = {
  messages?: Message[];
  error?: string;
  conversationId?: number | null;
  conversationKind?: "companion" | "escort";
  adminWarning?: string | null;
  memberCompleted?: boolean;
  companionCompleted?: boolean;
};

type CompanionPersonaId = "aria" | "sanne" | "clara" | "marcus" | "lukas";
type BotTarget = {
  id: CompanionPersonaId;
  name: string;
  tagline: string;
  initials: string;
  avatarUrl: string;
};
const botById: Record<CompanionPersonaId, BotTarget> = {
  aria: {
    id: "aria",
    name: "Aria",
    tagline: "Nairobi · Online now",
    initials: "AR",
    avatarUrl: "/images/profiles/sofia-pt.jpg",
  },
  sanne: {
    id: "sanne",
    name: "Sanne",
    tagline: "Amsterdam · Online now",
    initials: "SA",
    avatarUrl: "/images/profiles/sanne-nl.jpg",
  },
  clara: {
    id: "clara",
    name: "Clara",
    tagline: "New York · Online now",
    initials: "CL",
    avatarUrl: "/images/profiles/clara-usa.jpg",
  },
  marcus: {
    id: "marcus",
    name: "Marcus",
    tagline: "Nairobi · Online now",
    initials: "MA",
    avatarUrl: "/images/profiles/lukas-de.jpg",
  },
  lukas: {
    id: "lukas",
    name: "Lukas",
    tagline: "Berlin · Online now",
    initials: "LU",
    avatarUrl: "/images/profiles/lukas-de.jpg",
  },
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
  const [selectedBot, setSelectedBot] = useState<CompanionPersonaId | null>(null);
  const [matchedBotIds, setMatchedBotIds] = useState<CompanionPersonaId[]>(["aria", "sanne", "clara"]);
  const [botMessages, setBotMessages] = useState<BotMessage[]>([]);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [currentUserRole, setCurrentUserRole] = useState<"member" | "companion" | null>(null);
  const [currentUserGender, setCurrentUserGender] = useState<string>("unspecified");
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [conversationKind, setConversationKind] = useState<"companion" | "escort">("companion");
  const [adminWarning, setAdminWarning] = useState<string | null>(null);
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
  const [botTyping, setBotTyping] = useState(false);
  const [replyTarget, setReplyTarget] = useState<{ id: number; senderName: string; body: string } | null>(null);
  const [chatImage, setChatImage] = useState<File | null>(null);
  const chatImageInputRef = useRef<HTMLInputElement | null>(null);
  const messagesBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const requestedId = Number(new URLSearchParams(window.location.search).get("person"));
    Promise.all([
      fetch("/api/conversations").then(async (response) => ({
        response,
        data: (await response.json()) as { people?: Person[]; error?: string },
      })),
      fetch("/api/auth/me").then(async (response) =>
        (await response.json()) as {
          user: { id: number; role: "member" | "companion"; gender?: string } | null;
        },
      ),
    ]).then(([contacts, session]) => {
      setCurrentUserId(session.user?.id ?? null);
      setCurrentUserRole(session.user?.role ?? null);
      const userGender = session.user?.gender ?? "unspecified";
      setCurrentUserGender(userGender);
      const matchedIds: CompanionPersonaId[] =
        userGender === "female" ? ["marcus", "lukas"] : ["aria", "sanne", "clara"];
      setMatchedBotIds(matchedIds);
      if (!session.user) {
        setError("Sign in to access your inbox and chat.");
        return;
      }
      if (!contacts.response.ok) {
        setError(contacts.data.error ?? "Sign in to see your conversations.");
        return;
      }
      const availablePeople = contacts.data.people ?? [];
      setPeople(availablePeople);
      const requestedPerson = availablePeople.find((person) => person.id === requestedId);
      if (requestedPerson) {
        setSelected(requestedPerson.id);
      } else if (availablePeople[0]) {
        setSelected(availablePeople[0].id);
      } else {
        setSelectedBot(matchedIds[0]);
      }
    }).catch(() => setError("We couldn’t reach Mingleo. Check your connection and try again."));
  }, []);

  useEffect(() => {
    if (selected === null || selectedBot !== null) return;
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
          setAdminWarning(data.adminWarning ?? null);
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
  }, [selected, selectedBot]);

  useEffect(() => {
    if (!selectedBot || !currentUserId) return;
    let cancelled = false;
    fetch(`/api/bot/chat?persona=${selectedBot}`)
      .then(async (res) => {
        const data = (await res.json()) as { messages?: BotMessage[]; error?: string };
        if (cancelled) return;
        if (res.ok) {
          setBotMessages(data.messages ?? []);
          setError("");
        } else {
          setError(data.error ?? "AI companion could not be loaded.");
        }
      })
      .catch(() => {
        if (!cancelled) setError("AI companion could not be reached.");
      });
    return () => {
      cancelled = true;
    };
  }, [selectedBot, currentUserId]);

  useEffect(() => {
    const box = messagesBoxRef.current;
    if (box) {
      box.scrollTop = box.scrollHeight;
    }
  }, [botMessages, messages, botTyping, selected, selectedBot]);

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!message.trim() && !chatImage) return;

    if (selectedBot) {
      const outgoing = message.trim();
      const activeReply = replyTarget;
      const attachedImage = chatImage;
      setMessage("");
      setReplyTarget(null);
      setChatImage(null);
      if (chatImageInputRef.current) chatImageInputRef.current.value = "";
      setBusy(true);
      setError("");
      const optimisticId = -Date.now();
      // Optimistically show the user's message right away
      setBotMessages((prev) => [
        ...prev,
        {
          id: optimisticId,
          senderRole: "user",
          body: outgoing || "Photo",
          replyToId: activeReply?.id ?? null,
          replyToSnippet: activeReply?.body.slice(0, 140) ?? null,
          createdAt: new Date().toISOString(),
        },
      ]);
      const clientTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const readPauseMs = 3500 + (outgoing.length % 4) * 500; // 3.5s–5.0s before "is typing…" appears
      const typingPauseTimer = window.setTimeout(() => setBotTyping(true), readPauseMs);
      try {
        const startedAt = Date.now();
        let response: Response;
        if (attachedImage) {
          const formData = new FormData();
          formData.set("persona", selectedBot);
          formData.set("message", outgoing);
          if (activeReply?.id) formData.set("replyToId", String(activeReply.id));
          formData.set("timeZone", clientTimeZone);
          formData.set("image", attachedImage);
          response = await fetch("/api/bot/chat", { method: "POST", body: formData });
        } else {
          response = await fetch("/api/bot/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              persona: selectedBot,
              message: outgoing,
              replyToId: activeReply?.id ?? null,
              timeZone: clientTimeZone,
            }),
          });
        }
        const data = (await response.json()) as { messages?: BotMessage[]; error?: string };
        if (!response.ok) {
          setBotMessages((prev) => prev.filter((m) => m.id !== optimisticId));
          setError(data.error ?? "Your message could not be sent.");
          return;
        }
        const nextMessages = data.messages ?? [];
        const latestBotReply = [...nextMessages].reverse().find((m) => m.senderRole === "bot")?.body ?? "";
        // Natural human reading pause + typing time scaled to reply length
        const typingDurationMs = Math.min(10000, Math.max(3800, 2600 + latestBotReply.length * 48));
        const totalTargetMs = readPauseMs + typingDurationMs;
        const remainingMs = totalTargetMs - (Date.now() - startedAt);
        if (remainingMs > 0) {
          setBotTyping(true);
          await new Promise((resolve) => window.setTimeout(resolve, remainingMs));
        }
        setBotMessages(nextMessages);
      } catch {
        setError("We couldn’t reach Mingleo. Check your connection and try again.");
      } finally {
        window.clearTimeout(typingPauseTimer);
        setBotTyping(false);
        setBusy(false);
      }
      return;
    }

    if (selected === null) return;
    setBusy(true);
    setError("");
    const activeReply = replyTarget;
    const attachedImage = chatImage;
    try {
      let response: Response;
      if (attachedImage) {
        const formData = new FormData();
        formData.set("personId", String(selected));
        formData.set("message", message);
        if (activeReply?.id) formData.set("replyToId", String(activeReply.id));
        formData.set("image", attachedImage);
        response = await fetch("/api/messages", { method: "POST", body: formData });
      } else {
        response = await fetch("/api/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ personId: selected, message, replyToId: activeReply?.id ?? null }),
        });
      }
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Your message could not be sent.");
        return;
      }
      setMessage("");
      setReplyTarget(null);
      setChatImage(null);
      if (chatImageInputRef.current) chatImageInputRef.current.value = "";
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

  async function resetBotChat() {
    if (!selectedBot) return;
    setBusy(true);
    try {
      await fetch(`/api/bot/chat?persona=${selectedBot}`, { method: "DELETE" });
      const res = await fetch(`/api/bot/chat?persona=${selectedBot}`);
      const data = (await res.json()) as { messages?: BotMessage[] };
      setBotMessages(data.messages ?? []);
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
        setSelectedBot(null);
        setSelected(list[0]?.id ?? null);
      }
    } catch {
      setError("Sample chats could not be loaded.");
    } finally {
      setSeeding(false);
    }
  }

  async function switchChatGender(nextGender: "male" | "female") {
    setCurrentUserGender(nextGender);
    const nextBots: CompanionPersonaId[] =
      nextGender === "female" ? ["marcus", "lukas"] : ["aria", "sanne", "clara"];
    setMatchedBotIds(nextBots);
    if (selectedBot && !nextBots.includes(selectedBot)) {
      setSelectedBot(nextBots[0]);
      setReplyTarget(null);
    }
    try {
      await fetch("/api/profile/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gender: nextGender }),
      });
    } catch {
      // ignore network error; local state updated
    }
  }

  const person = people.find((item) => item.id === selected);
  const matchedBots = matchedBotIds.map((id) => botById[id]);
  const activeBot = selectedBot ? botById[selectedBot] : null;
  const needsMembership = error.includes("KES 299");
  const needsConversationPayment = error.includes("$5");
  const needsSignIn = error.includes("Sign in") || !currentUserId;
  const currentUserCompleted = currentUserRole === "member" ? memberCompleted : companionCompleted;
  const otherUserCompleted = currentUserRole === "member" ? companionCompleted : memberCompleted;

  return (
    <main className="product-page">
      <ProductHeader />
      <section className="product-content">
        <div className="product-kicker">A NOTE, A HELLO, A GOOD CHAT</div>
        <h1>Your <em>inbox.</em></h1>
        <p className="product-lede">Sign in to chat with companions, unlocked escorts, and online members in real time.</p>
        {completionNotice && <div className="payment-alert">{completionNotice}</div>}
        {reportSuccess && <div className="payment-alert">{reportSuccess}</div>}
        <div className="chat-layout">
          <aside className="chat-list">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", borderBottom: "1px solid #eae3d6", background: "#fffdf8", gap: 8 }}>
              <h2 style={{ margin: 0, padding: 0, border: 0 }}>People</h2>
              {currentUserId && (
                <div style={{ display: "inline-flex", gap: 4 }} role="group" aria-label="I am">
                  <button
                    type="button"
                    className={`profile-chip-btn ${currentUserGender === "male" ? "is-active" : ""}`}
                    style={currentUserGender === "male" ? { background: "#234232", color: "#fff", borderColor: "#234232", padding: "3px 8px", fontSize: 10.5 } : { padding: "3px 8px", fontSize: 10.5 }}
                    onClick={() => void switchChatGender("male")}
                  >
                    Man
                  </button>
                  <button
                    type="button"
                    className={`profile-chip-btn ${currentUserGender === "female" ? "is-active" : ""}`}
                    style={currentUserGender === "female" ? { background: "#234232", color: "#fff", borderColor: "#234232", padding: "3px 8px", fontSize: 10.5 } : { padding: "3px 8px", fontSize: 10.5 }}
                    onClick={() => void switchChatGender("female")}
                  >
                    Woman
                  </button>
                </div>
              )}
            </div>
            {people.map((item) => (
              <button
                className={`chat-contact ${selectedBot === null && item.id === selected ? "active" : ""}`}
                key={item.id}
                onClick={() => { setSelectedBot(null); setSelected(item.id); setReplyTarget(null); }}
              >
                <span className="chat-contact-avatar portrait-sage">{item.initials}</span>
                <span>
                  <span className="chat-contact-name">{item.name}</span>
                  <span className="chat-contact-preview">
                    {item.kind === "escort" ? "Unlocked chat" : item.bio || item.country}
                  </span>
                </span>
              </button>
            ))}
            {currentUserId && matchedBots.map((bot) => (
              <button
                className={`chat-contact ${selectedBot === bot.id ? "active" : ""}`}
                key={bot.id}
                onClick={() => { setSelected(null); setSelectedBot(bot.id); setReplyTarget(null); }}
              >
                <span className="chat-contact-avatar portrait-rose chat-has-status">
                  <img
                    src={bot.avatarUrl}
                    alt={bot.name}
                    style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "999px" }}
                  />
                  <span className="chat-online-dot" aria-hidden="true" />
                </span>
                <span>
                  <span className="chat-contact-name">{bot.name}</span>
                  <span className="chat-contact-preview">{bot.tagline}</span>
                </span>
              </button>
            ))}
          </aside>
          <section className="chat-room">
            {needsSignIn ? (
              <div className="chat-messages">
                <div className="chat-empty">
                  Sign in with a registered adult account to chat.<br />
                  <Link className="text-link" href="/">Sign in or create an account <ArrowUpRight size={14} /></Link>
                </div>
              </div>
            ) : activeBot ? (
              <>
                <header className="chat-room-header">
                  <span className="chat-contact-avatar portrait-rose">
                    <img
                      src={activeBot.avatarUrl}
                      alt={activeBot.name}
                      style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "999px" }}
                    />
                  </span>
                  <div>
                    <h2>{activeBot.name}</h2>
                    <span>{activeBot.tagline}</span>
                  </div>
                  <div className="chat-header-actions">
                    <button type="button" className="profile-chip-btn" disabled={busy} onClick={() => void resetBotChat()}>
                      <RotateCcw size={12} /> Clear chat
                    </button>
                  </div>
                </header>
                <div className="chat-messages" ref={messagesBoxRef} aria-live="polite">
                  {botMessages.map((item) => (
                    <div
                      className={`chat-bubble-row ${item.senderRole === "user" ? "mine" : ""}`}
                      key={item.id}
                    >
                      <div className={`chat-bubble ${item.senderRole === "user" ? "mine" : ""}`}>
                        {item.replyToSnippet && (
                          <div className="chat-reply-quote">{item.replyToSnippet}</div>
                        )}
                        {item.imageKey && (
                          <img
                            src={`/api/bot/chat/${item.id}/image`}
                            alt="Shared in chat"
                            className="chat-shared-image"
                          />
                        )}
                        {item.body && <div>{item.body}</div>}
                      </div>
                      {item.id > 0 && (
                        <button
                          type="button"
                          className="chat-reply-btn"
                          title="Reply to this message"
                          aria-label="Reply to this message"
                          onClick={() =>
                            setReplyTarget({
                              id: item.id,
                              senderName: item.senderRole === "user" ? "You" : activeBot.name,
                              body: item.body,
                            })
                          }
                        >
                          <Reply size={13} />
                        </button>
                      )}
                    </div>
                  ))}
                  {botTyping && (
                    <div className="chat-bubble chat-bubble-typing">
                      {activeBot.name} is typing…
                    </div>
                  )}
                </div>
                {error && <p className="form-error" style={{ padding: "0 12px" }} role="alert">{error}</p>}
                {replyTarget && (
                  <div className="chat-reply-bar">
                    <span>
                      Replying to <strong>{replyTarget.senderName}</strong>: {replyTarget.body.slice(0, 90)}
                    </span>
                    <button type="button" aria-label="Cancel reply" onClick={() => setReplyTarget(null)}>
                      <X size={13} />
                    </button>
                  </div>
                )}
                {chatImage && (
                  <div className="chat-reply-bar">
                    <span>Photo ready (scanned on send): <strong>{chatImage.name}</strong></span>
                    <button
                      type="button"
                      aria-label="Remove photo"
                      onClick={() => {
                        setChatImage(null);
                        if (chatImageInputRef.current) chatImageInputRef.current.value = "";
                      }}
                    >
                      <X size={13} />
                    </button>
                  </div>
                )}
                <form className="chat-compose" onSubmit={sendMessage}>
                  <input
                    ref={chatImageInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    style={{ display: "none" }}
                    onChange={(event) => setChatImage(event.target.files?.[0] ?? null)}
                  />
                  <button
                    type="button"
                    className="chat-attach-btn"
                    title="Attach photo (scanned for contact details)"
                    aria-label="Attach photo"
                    disabled={busy}
                    onClick={() => chatImageInputRef.current?.click()}
                  >
                    <ImagePlus size={16} />
                  </button>
                  <input
                    aria-label="Write a message"
                    maxLength={1000}
                    placeholder={`Message ${activeBot.name}…`}
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                  />
                  <button aria-label="Send message" disabled={busy}><Send size={16} /></button>
                </form>
              </>
            ) : person ? (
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
                ) : (
                  <>
                    {adminWarning && (
                      <div className="form-error" style={{ padding: "9px 14px", background: "#fff0f0", borderBottom: "1px solid #f0c5c5", margin: 0 }} role="alert">
                        <strong>Moderation warning:</strong> {adminWarning}
                      </div>
                    )}
                    <div className="chat-messages" ref={messagesBoxRef} aria-live="polite">
                      {messages.length ? messages.map((item) => (
                        <div
                          className={`chat-bubble-row ${item.senderId === currentUserId ? "mine" : ""}`}
                          key={item.id}
                        >
                          <div className={`chat-bubble ${item.senderId === currentUserId ? "mine" : ""}`}>
                            {item.replyToSnippet && (
                              <div className="chat-reply-quote">{item.replyToSnippet}</div>
                            )}
                            {item.imageKey && (
                              <img
                                src={`/api/messages/${item.id}/image`}
                                alt="Shared in chat"
                                className="chat-shared-image"
                              />
                            )}
                            {item.body && <div>{item.body}</div>}
                          </div>
                          <button
                            type="button"
                            className="chat-reply-btn"
                            title="Reply to this message"
                            aria-label="Reply to this message"
                            onClick={() =>
                              setReplyTarget({
                                id: item.id,
                                senderName: item.senderId === currentUserId ? "You" : person.name,
                                body: item.body,
                              })
                            }
                          >
                            <Reply size={13} />
                          </button>
                        </div>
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
                    {replyTarget && (
                      <div className="chat-reply-bar">
                        <span>
                          Replying to <strong>{replyTarget.senderName}</strong>: {replyTarget.body.slice(0, 90)}
                        </span>
                        <button type="button" aria-label="Cancel reply" onClick={() => setReplyTarget(null)}>
                          <X size={13} />
                        </button>
                      </div>
                    )}
                    {chatImage && (
                      <div className="chat-reply-bar">
                        <span>Photo ready (scanned on send): <strong>{chatImage.name}</strong></span>
                        <button
                          type="button"
                          aria-label="Remove photo"
                          onClick={() => {
                            setChatImage(null);
                            if (chatImageInputRef.current) chatImageInputRef.current.value = "";
                          }}
                        >
                          <X size={13} />
                        </button>
                      </div>
                    )}
                    <form className="chat-compose" onSubmit={sendMessage}>
                      <input
                        ref={chatImageInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        style={{ display: "none" }}
                        onChange={(event) => setChatImage(event.target.files?.[0] ?? null)}
                      />
                      <button
                        type="button"
                        className="chat-attach-btn"
                        title="Attach photo (scanned for contact details)"
                        aria-label="Attach photo"
                        disabled={busy || currentUserCompleted || otherUserCompleted}
                        onClick={() => chatImageInputRef.current?.click()}
                      >
                        <ImagePlus size={16} />
                      </button>
                      <input aria-label="Write a message" maxLength={1000} placeholder={`Say hello to ${person.name}…`} value={message} onChange={(event) => setMessage(event.target.value)} />
                      <button aria-label="Send message" disabled={busy || currentUserCompleted || otherUserCompleted}><Send size={16} /></button>
                    </form>
                  </>
                )}
              </>
            ) : (
              <div className="chat-messages">
                <div className="chat-empty">{error || "No conversations yet. Pick someone on the left or load sample chats."}<br />
                  {needsMembership && <CheckoutButton />}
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
        <p id="community-guidelines" className="chat-warning">Never share passwords or payment details in chat. Phone numbers, emails, @usernames, and social handles/platforms (Instagram, WhatsApp, Telegram, etc.) cannot be shared unless registered as an escort.</p>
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
