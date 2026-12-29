"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, MessageCircle, ShieldCheck } from "lucide-react";

const choices = [
  {
    goal: "find_company",
    label: "I’m here to find someone to talk to",
    response: "Take your time browsing. Starting a conversation costs USD 5, and seekers don’t earn from chats.",
    href: "/discover",
    link: "Browse companions",
  },
  {
    goal: "earn_as_companion",
    label: "I’d like to earn as a companion",
    response: "Companion membership is KES 299 for six months. Companions earn after both people mark a chat complete, with payout terms disclosed in the companion agreement.",
    href: "/#for-companions",
    link: "See companion details",
  },
  {
    goal: "learn_safety",
    label: "I want to understand the safety basics",
    response: "Keep payment details and private contact information out of chat. Mingleo is for adults 18+.",
    href: "/#faq",
    link: "Read the safety answers",
  },
];

export default function SignupGuide() {
  const [selected, setSelected] = useState<(typeof choices)[number] | null>(null);
  const [error, setError] = useState("");

  async function choose(choice: (typeof choices)[number]) {
    setError("");
    try {
      const response = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal: choice.goal }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "Your preference could not be saved.");
        return;
      }
      setSelected(choice);
    } catch {
      setError("We couldn’t save that choice. Please try again.");
    }
  }

  return (
    <aside className="signup-guide" aria-labelledby="signup-guide-title">
      <div className="signup-guide-icon"><MessageCircle size={19} /></div>
      <div className="signup-guide-copy">
        <div className="product-kicker">YOUR WELCOME GUIDE · AUTOMATED</div>
        <h2 id="signup-guide-title">What brings you here?</h2>
        {selected ? (
          <>
            <p>{selected.response}</p>
            <Link href={selected.href} className="text-link">{selected.link} <ArrowRight size={14} /></Link>
          </>
        ) : (
          <div className="signup-guide-choices">
            {choices.map((choice) => (
              <button type="button" key={choice.goal} onClick={() => void choose(choice)}>
                {choice.label} <ArrowRight size={13} />
              </button>
            ))}
          </div>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <p className="signup-guide-note"><ShieldCheck size={13} /> This is an automated welcome, not a person pretending to chat.</p>
      </div>
    </aside>
  );
}
