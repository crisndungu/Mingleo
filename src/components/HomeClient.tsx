"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Heart,
  LockKeyhole,
  Menu,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { companions, countries, openCountries, type CountryCode, type MemberRole } from "@/lib/data";
import MingleoLogo from "@/components/MingleoLogo";
import VerifiedBadge from "@/components/VerifiedBadge";

export type PublicCreatorCard = {
  id: number;
  name: string;
  country: string;
  city: string;
  bio: string;
  interests: string[];
  postCount: number;
  startingPriceKes: number;
  hasAvatar: boolean;
  smileVerified: boolean;
};

export type SpotlightCard = {
  id: number;
  name: string;
  country: string;
  city: string;
  bio: string;
  interests: string[];
  hasAvatar: boolean;
  smileVerified: boolean;
  badge: string;
  href: string;
};

type Account = {
  id: number;
  displayName: string;
  email: string;
  country: CountryCode;
  role: MemberRole;
  membershipActive: boolean;
};

type AuthMode = "join" | "signin";

const countryNames = Object.fromEntries(countries.map((country) => [country.code, country.name]));

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default function HomeClient({
  initialCreators,
  initialSpotlight,
}: {
  initialCreators: PublicCreatorCard[];
  initialSpotlight: SpotlightCard[];
}) {
  const router = useRouter();
  const [account, setAccount] = useState<Account | null>(null);
  const [selectedCountry, setSelectedCountry] = useState<CountryCode>("KE");
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  const [authError, setAuthError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [waitlistSent, setWaitlistSent] = useState(false);
  const [selectedRole, setSelectedRole] = useState<MemberRole>("member");

  useEffect(() => {
    fetch("/api/auth/me")
      .then(async (response) => {
        const data = (await response.json()) as { user: Account | null };
        if (data.user) {
          setAccount(data.user);
          setSelectedCountry(data.user.country);
        }
      })
      .catch(() => setNotice("We couldn’t check your session. Please refresh and try again."));
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setAuthMode(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  async function startCheckout(purpose: "companion_membership" = "companion_membership") {
    setBusy(true);
    setAuthError("");
    try {
      const response = await fetch("/api/payments/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose }),
      });
      const data = (await response.json()) as { authorizationUrl?: string; error?: string };
      if (!response.ok || !data.authorizationUrl) {
        setNotice(data.error ?? "Checkout could not be started. Please try again.");
        return;
      }
      window.location.assign(data.authorizationUrl);
    } catch {
      setNotice("We couldn’t reach checkout. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setAuthError("");
    const formData = new FormData(event.currentTarget);
    const isJoining = authMode === "join";
    const payload = isJoining
      ? {
          displayName: formData.get("displayName"),
          email: formData.get("email"),
          password: formData.get("password"),
          country: formData.get("country"),
          role: formData.get("role"),
          gender: formData.get("gender"),
          ageConfirmed: formData.get("ageConfirmed") === "on",
          bio: formData.get("bio"),
          interests: formData.get("interests"),
        }
      : { email: formData.get("email"), password: formData.get("password") };
    try {
      const response = await fetch(isJoining ? "/api/auth/signup" : "/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const rawText = await response.text();
      let data: { error?: string } = {};
      try {
        data = rawText ? (JSON.parse(rawText) as { error?: string }) : {};
      } catch {
        data = {};
      }
      if (!response.ok) {
        setAuthError(
          data.error ??
            (response.status >= 500
              ? "Server error while creating or signing into your account. Please try again shortly."
              : "We couldn’t save that. Please try again."),
        );
        return;
      }
      const me = await fetch("/api/auth/me");
      const session = (await me.json()) as { user: (Account & { isAdmin?: boolean }) | null };
      setAccount(session.user);
      setAuthMode(null);
      if (session.user?.isAdmin) {
        router.push("/admin");
      } else if (!isJoining) {
        router.push("/settings/profile");
      } else if (session.user?.role === "companion" && !session.user.membershipActive) {
        await startCheckout("companion_membership");
      } else if (session.user) {
        router.push("/settings/profile");
      }
    } catch {
      setAuthError("We couldn’t reach Mingleo. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function joinWaitlist(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    const formData = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: formData.get("waitlistEmail"),
          country: selectedCountry,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setNotice(data.error ?? "We couldn’t add you to the list. Please try again.");
        return;
      }
      setWaitlistSent(true);
    } catch {
      setNotice("We couldn’t reach Mingleo. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  function openJoin(role: MemberRole = "member") {
    setAuthError("");
    setMenuOpen(false);
    setSelectedRole(role);
    if (role === "companion" && selectedCountry !== "KE") {
      setSelectedCountry("KE");
    }
    setAuthMode("join");
  }

  function goToCommunity() {
    if (!account) {
      openJoin();
      return;
    }
    if (account.role === "companion" && !account.membershipActive) {
      router.push("/dashboard");
      return;
    }
    router.push("/discover");
  }

  return (
    <main id="top" className="home-main">
      <div className="announcement">
        <span className="announcement-dot" />
        <span>Ways to earn money online in Kenya — all you need is a phone and a ring light.</span>
        <a href="#for-companions">Start earning <ArrowUpRight size={14} /></a>
      </div>

      <header className="site-header">
        <MingleoLogo />
        <nav
          id="main-navigation"
          className={`main-nav ${menuOpen ? "nav-open" : ""}`}
          aria-label="Main navigation"
        >
          <a href="#people" onClick={() => setMenuOpen(false)}>Find your person</a>
          <Link href="/creators" onClick={() => setMenuOpen(false)}>Creators</Link>
          <a href="#how-it-works" onClick={() => setMenuOpen(false)}>How it works</a>
          <a href="#for-companions" onClick={() => setMenuOpen(false)}>Earn online</a>
          <Link href="/escorts" onClick={() => setMenuOpen(false)}>Adult discovery</Link>
          {account && <Link href="/inbox" onClick={() => setMenuOpen(false)}>Your inbox</Link>}
          {!account && (
            <div className="mobile-nav-actions">
              <button
                type="button"
                className="mobile-nav-signin"
                onClick={() => { setMenuOpen(false); setAuthError(""); setAuthMode("signin"); }}
              >
                Sign in
              </button>
              <button
                type="button"
                className="button button-small button-coral"
                onClick={() => openJoin()}
              >
                Join Mingleo <ArrowRight size={15} />
              </button>
            </div>
          )}
        </nav>
        <div className="header-actions">
          <label className="country-select">
            <span className="sr-only">Choose your country</span>
            <select
              value={selectedCountry}
              onChange={(event) => setSelectedCountry(event.target.value as CountryCode)}
              aria-label="Choose your country"
            >
              {countries.map((country) => (
                <option value={country.code} key={country.code}>{country.mark} {country.code}</option>
              ))}
            </select>
            <ChevronDown size={13} aria-hidden="true" />
          </label>
          {account ? (
            <>
              <Link className="button button-small button-dark header-cta" href="/dashboard">My space <ArrowRight size={15} /></Link>
              <button
                className="avatar-mini"
                onClick={async () => {
                  await fetch("/api/auth/logout", { method: "POST" });
                  setAccount(null);
                }}
                title="Sign out"
              >
                {account.displayName.slice(0, 1).toUpperCase()}
              </button>
            </>
          ) : (
            <>
              <button className="sign-in header-signin" onClick={() => { setAuthError(""); setAuthMode("signin"); }}>Sign in</button>
              <button className="button button-small button-dark header-cta" onClick={() => openJoin()}>
                Join Mingleo <ArrowRight size={15} />
              </button>
            </>
          )}
          <button
            className="menu-toggle"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle navigation"
            aria-expanded={menuOpen}
            aria-controls="main-navigation"
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </header>

      {notice && <div className="notice-banner" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss"><X size={15} /></button></div>}

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> MORE HUMAN, LESS ALONE</div>
          <h1>Good company,<br /><em>on your terms.</em></h1>
          <p className="hero-description">Meet thoughtful people, share real conversation, or discover new ways to earn money online in Kenya as a companion or creator. All you need is a phone and a ring light to start from home.</p>
          <div className="hero-actions">
            <button className="button button-coral" onClick={goToCommunity}>
              Find your person <ArrowRight size={17} />
            </button>
            <Link className="text-link" href="/creators">Explore creators <ArrowDownRight size={15} /></Link>
          </div>
          <div className="hero-proof">
            <div className="proof-avatars" aria-hidden="true">
              <span className="proof-avatar proof-rose">A</span><span className="proof-avatar proof-sage">J</span><span className="proof-avatar proof-gold">T</span>
            </div>
            <span>A small hello can mean a lot.</span>
          </div>
        </div>
        <div className="hero-art" aria-label="Illustration celebrating thoughtful conversation">
          <div className="art-paper">
            <div className="art-topline"><span>GOOD CONVERSATIONS CLUB</span><span>NO. 001</span></div>
            <div className="sun-shape" />
            <div className="art-person art-person-one"><span>AM</span></div>
            <div className="art-person art-person-two"><span>TO</span></div>
            <div className="art-scribble">you + me<br />= a good day</div>
            <div className="art-caption"><span className="caption-star">✳</span><span>MAKE SPACE FOR<br /><strong>A REAL HELLO</strong></span></div>
            <div className="art-tape" />
          </div>
          <div className="hero-note"><Heart size={16} fill="currentColor" /> Good company, no small talk required.</div>
          <span className="hero-spark hero-spark-one" aria-hidden="true">✳</span>
          <span className="hero-spark hero-spark-two" aria-hidden="true">✳</span>
        </div>
      </section>

      <div className="country-ribbon">
        <span className="ribbon-label">A warmer hello, across</span>
        <div className="ribbon-countries">
          {countries.map((country) => (
            <button
              key={country.code}
              className={`ribbon-country ${selectedCountry === country.code ? "ribbon-active" : ""}`}
              onClick={() => setSelectedCountry(country.code)}
              title={country.name}
            >
              <span>{country.mark}</span> {country.code === "US" ? "USA" : country.name}
            </button>
          ))}
        </div>
        <span className="ribbon-spacer" />
        <span className="ribbon-note"><ShieldCheck size={15} /> Adults only · 18+</span>
      </div>

      <section className="people-section section-wrap" id="people">
        <div className="section-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-line" /> MEET THE COMMUNITY</div>
            <h2>Someone worth<br /><em>hearing about.</em></h2>
          </div>
          <div className="section-intro">
            <p>Meet warm, thoughtful people who have joined Mingleo across Kenya, the UK, USA, and Europe. Browse a little. Say hello when it feels right.</p>
            <Link href="/discover" className="text-link">Meet the community <ArrowRight size={15} /></Link>
          </div>
        </div>
        {initialSpotlight.length > 0 && (
          <div className="people-grid community-live-grid">
            {initialSpotlight.map((member, index) => {
              const color = ["sage", "rose", "gold", "blue"][index % 4];
              return (
                <article className="person-card" key={`live-${member.id}`}>
                  <div className={`person-art person-art-${color} ${member.hasAvatar ? "person-art-photo" : ""}`}>
                    {member.hasAvatar ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className="person-photo" src={`/api/users/${member.id}/avatar`} alt={`${member.name} profile photo`} loading="lazy" />
                    ) : (
                      <>
                        <span className={`person-portrait portrait-${color}`}>{getInitials(member.name)}</span>
                        <span className="person-star">✳</span>
                      </>
                    )}
                    <span className={`person-art-number ${member.hasAvatar ? "person-photo-badge" : ""}`}>{member.badge}</span>
                    <span className={`person-city ${member.hasAvatar ? "person-photo-city" : ""}`}>{member.city}, {member.country}</span>
                  </div>
                  <div className="person-details">
                    <div className="person-name-line">
                      <h3>{member.name}</h3>
                      {member.smileVerified && <VerifiedBadge />}
                    </div>
                    <p>{member.bio}</p>
                    {member.interests.length > 0 && (
                      <div className="interest-list">{member.interests.slice(0, 3).map((interest) => <span key={interest}>{interest}</span>)}</div>
                    )}
                    <Link className="person-message" href={member.href}>
                      View profile <ArrowUpRight size={15} />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        <div className="people-grid">
          {companions.map((person, index) => (
            <article className={`person-card person-card-${person.color}`} key={person.id}>
              <div className={`person-art person-art-${person.color} person-art-photo`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="person-photo"
                  src={person.photo}
                  alt={`${person.name} from ${person.city}, ${person.country}`}
                  loading="lazy"
                />
                <span className="person-art-number person-photo-badge">0{index + 1}</span>
                <span className="person-city person-photo-city">{person.city}, {person.country}</span>
              </div>
              <div className="person-details">
                <div className="person-name-line"><h3>{person.name}, {person.age}</h3></div>
                <p>{person.intro}</p>
                <div className="interest-list">{person.interests.map((interest) => <span key={interest}>{interest}</span>)}</div>
                <button
                  className="person-message"
                  onClick={() => {
                    goToCommunity();
                  }}
                >
                  Browse companions <ArrowUpRight size={15} />
                </button>
              </div>
            </article>
          ))}
        </div>
        <p className="profile-note"><span>✳</span> Illustrative profiles shown. Live companion listings appear in Discover. Companions are independent adults, not counsellors or emergency support.</p>
      </section>

      <section className="creators-showcase section-wrap" id="creators">
        <div className="section-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-line" /> CREATORS IN KENYA</div>
            <h2>Creators who<br /><em>have posted.</em></h2>
          </div>
          <div className="section-intro">
            <p>Discover adult creators publishing exclusive one-time-view drops on Mingleo. All you need is a phone, good lighting, and a ring light to start posting.</p>
            <Link href="/creators" className="text-link">Browse all creators <ArrowRight size={15} /></Link>
          </div>
        </div>
        {initialCreators.length > 0 ? (
          <div className="people-grid">
            {initialCreators.map((creator, index) => {
              const color = ["sage", "rose", "blue", "gold"][index % 4];
              return (
                <article className="person-card" key={creator.id}>
                  <div className={`person-art person-art-${color} ${creator.hasAvatar ? "person-art-photo" : ""}`}>
                    {creator.hasAvatar ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className="person-photo" src={`/api/users/${creator.id}/avatar`} alt={`${creator.name} profile photo`} loading="lazy" />
                    ) : (
                      <>
                        <span className={`person-portrait portrait-${color}`}>{getInitials(creator.name)}</span>
                        <span className="person-star">✳</span>
                      </>
                    )}
                    <span className={`person-art-number ${creator.hasAvatar ? "person-photo-badge" : ""}`}>{creator.city}</span>
                    <span className={`person-city ${creator.hasAvatar ? "person-photo-city" : ""}`}>
                      {creator.postCount} post{creator.postCount === 1 ? "" : "s"} · From KES {creator.startingPriceKes.toLocaleString()}
                    </span>
                  </div>
                  <div className="person-details">
                    <div className="person-name-line"><h3>{creator.name}</h3>{creator.smileVerified && <VerifiedBadge />}</div>
                    <p>{creator.bio || `Sharing content from ${creator.city}, Kenya.`}</p>
                    {creator.interests.length > 0 && (
                      <div className="interest-list">
                        {creator.interests.slice(0, 3).map((interest) => <span key={interest}>{interest}</span>)}
                      </div>
                    )}
                    <Link className="person-message" href={`/creators/${creator.id}`}>
                      View creator profile <ArrowUpRight size={15} />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="creator-empty-banner">
            <Sparkles size={22} />
            <div>
              <h3>Be among the first creators featured here.</h3>
              <p>Publish your first post from your creator studio and your profile appears automatically on the home page, Discover, and Creators directory.</p>
            </div>
            <Link href="/settings/profile" className="button button-dark button-small">
              Create profile <ArrowRight size={15} />
            </Link>
          </div>
        )}
      </section>

      <section className="how-section" id="how-it-works">
        <div className="how-inner section-wrap">
          <div className="how-heading">
            <div className="eyebrow eyebrow-light"><span className="eyebrow-line" /> EASY DOES IT</div>
            <h2>Connection,<br /><em>without the fuss.</em></h2>
            <p>Here’s all it takes to make a little more room for people—or start earning online from your own space.</p>
            <span className="how-flower" aria-hidden="true">✳</span>
          </div>
          <div className="steps">
            <div className="step"><span className="step-number">01</span><span className="step-icon"><Heart size={21} /></span><div><h3>Find your kind of person</h3><p>Browse companion and creator profiles by interests, city, and the kind of experience you’re after.</p></div></div>
            <div className="step"><span className="step-number">02</span><span className="step-icon"><MessageCircle size={21} /></span><div><h3>Say hello or publish content</h3><p>Send a message, start a conversation, or set up a simple corner with a ring light to post creator drops.</p></div></div>
            <div className="step"><span className="step-number">03</span><span className="step-icon"><Sparkles size={21} /></span><div><h3>Grow on your own terms</h3><p>Make it a small daily ritual—or turn your personality and creativity into flexible online income in Kenya.</p></div></div>
          </div>
        </div>
      </section>

      <section className="membership-section section-wrap">
        <div className="membership-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> A LITTLE SOMETHING THAT GOES A LONG WAY</div>
          <h2>One small step<br />to <em>more connection.</em></h2>
          <p>Choose someone you’d like to talk with and pay per conversation. Seekers pay for the chat and never receive chat earnings.</p>
          <div className="membership-price">
            <div className="price-mark">USD</div>
            <div><strong>5</strong><span>per conversation</span></div>
          </div>
          <p className="price-note">Pay to start a chat. Seekers are not paid for conversations.</p>
          <button
            className="button button-coral"
            onClick={() => {
              goToCommunity();
            }}
          >
            {account ? "Explore the community" : "Find good company"} <ArrowRight size={16} />
          </button>
        </div>
        <div className="membership-card-wrap">
          <div className="membership-card">
            <span className="card-flower" aria-hidden="true">✳</span>
            <span className="card-label">ONE CONVERSATION</span>
            <h3>A little more<br /><em>together.</em></h3>
            <ul>
              <li><Check size={15} /> One-to-one conversation</li>
              <li><Check size={15} /> Clear per-chat pricing</li>
              <li><Check size={15} /> Seekers do not earn from chats</li>
            </ul>
            <div className="card-bottom"><span>GOOD COMPANY STARTS HERE</span><span aria-hidden="true">✳</span></div>
          </div>
          <div className="payment-note"><LockKeyhole size={15} /> Your payment details stay with our payment partner.</div>
        </div>
      </section>

      <section className="companions-section" id="for-companions">
        <div className="companions-inner section-wrap">
          <div className="companion-stamp"><Heart size={28} /><span>ALL YOU<br />NEED IS A<br />RING LIGHT</span></div>
          <div>
            <div className="eyebrow eyebrow-light"><span className="eyebrow-line" /> WAYS TO EARN MONEY ONLINE IN KENYA</div>
            <h2>Ready to earn online?<br /><em>All you need is a ring light.</em></h2>
            <p>Whether you enjoy great conversations as a companion or publishing exclusive photos and videos as a creator, Mingleo makes it simple to earn money in Kenya from home. Join as a companion for KES 299 every six months, or activate your creator profile and start posting.</p>
            <div className="companion-ctas">
              <button className="button button-paper" onClick={() => openJoin("companion")}>
                Become a companion <ArrowUpRight size={16} />
              </button>
              <Link className="text-link text-link-light" href="/creators">
                See active creators <ArrowRight size={15} />
              </Link>
            </div>
            <p className="companion-note">Full revenue share and payout terms are disclosed in your companion or creator agreement. Payouts are processed once your available balance reaches at least KES 1,500. Open to adults 18+.</p>
          </div>
          <div className="companion-doodle" aria-hidden="true"><span>✳</span><span>✿</span><span>✳</span></div>
        </div>
      </section>

      <section className="faq-section section-wrap" id="faq">
        <div className="faq-heading">
          <div className="eyebrow"><span className="eyebrow-line" /> CLEAR ANSWERS, ALWAYS</div>
          <h2>Good questions.<br /><em>Honest answers.</em></h2>
          <p>Money and trust matter. Here’s how earning online, chats, and account safety work.</p>
        </div>
        <div className="faq-list">
          <details>
            <summary>How can I earn money online in Kenya with Mingleo?</summary>
            <p>Mingleo offers two simple ways to earn money in Kenya from home: join as a paid companion for one-to-one conversations, or publish view-once photo and video content as a creator. All you need is a smartphone, a calm space, and a ring light to look your best.</p>
          </details>
          <details>
            <summary>Is Mingleo legit?</summary>
            <p>Use Mingleo’s hosted IntaSend checkout for platform payments. Never send money directly to another member or share payment details in chat.</p>
          </details>
          <details>
            <summary>What will I pay?</summary>
            <p>Seekers pay $5 to start a conversation and do not earn from it. Companions pay KES 299 for six months of membership. Creators set the price for each content drop they publish.</p>
          </details>
          <details>
            <summary>How do companions and creators get paid?</summary>
            <p>Companion earnings are recorded after both people mark a conversation complete, and creator earnings are recorded after each paid unlock. Exact earning rates and payout terms are disclosed in your signed contract or agreement. Payouts are processed once your available balance reaches at least KES 1,500.</p>
          </details>
          <details>
            <summary>How do creators get discovered?</summary>
            <p>As soon as you enable your creator profile and publish at least one post, your public creator profile automatically appears on the home page, Discover, and the Creators directory so new fans can find and unlock your work.</p>
          </details>
          <details>
            <summary>Is this therapy or dating?</summary>
            <p>Companion chats are friendly conversation between adults, not counselling or emergency support. Any separate adult discovery listings have their own profile and verification rules.</p>
          </details>
        </div>
      </section>

      <section className="safety-section section-wrap">
        <div className="safety-icon"><ShieldCheck size={24} /></div>
        <div className="safety-copy"><div className="eyebrow"><span className="eyebrow-line" /> A KINDER KIND OF SPACE</div><h2>Good company.<br /><em>Good boundaries.</em></h2></div>
        <div className="safety-points">
          <div><Check size={16} /><span>For adults 18 and over</span></div>
          <div><Check size={16} /><span>Friendly, platonic conversation</span></div>
          <div><Check size={16} /><span>Never a replacement for professional care</span></div>
          <div><Check size={16} /><span>Keep personal and payment details private</span></div>
        </div>
      </section>

      <section className="waitlist-section section-wrap">
        <div className="waitlist-sun" aria-hidden="true">✳</div>
        <div className="waitlist-copy"><div className="eyebrow"><span className="eyebrow-line" /> {(openCountries as readonly string[]).includes(selectedCountry) ? "COME ON IN" : "COMING TO MORE PLACES"}</div><h2>{(openCountries as readonly string[]).includes(selectedCountry) ? <>A good hello<br /><em>is closer.</em></> : <>Not open where<br /><em>you are just yet?</em></>}</h2><p>{(openCountries as readonly string[]).includes(selectedCountry) ? `Mingleo is open in ${countryNames[selectedCountry]}. Create your account and meet the community.` : `We’re growing carefully. Leave your email and we’ll let you know when membership opens in ${countryNames[selectedCountry]}.`}</p></div>
        <form className="waitlist-form" onSubmit={joinWaitlist}>
          {(openCountries as readonly string[]).includes(selectedCountry) ? <button type="button" className="button button-dark" onClick={goToCommunity}>Join Mingleo <ArrowRight size={15} /></button> : waitlistSent ? <div className="waitlist-success"><Check size={19} /> You’re on the list. We’ll be in touch.</div> : <>
            <label htmlFor="waitlist-email">Your email address</label>
            <div className="waitlist-input-row"><input id="waitlist-email" name="waitlistEmail" type="email" placeholder="you@example.com" required /><button className="button button-dark" disabled={busy}>Keep me posted <ArrowRight size={15} /></button></div>
            <span className="waitlist-small">No spam, just a note when we’re ready.</span>
            {notice && <span className="form-error" role="alert">{notice}</span>}
          </>}
        </form>
      </section>

      <footer className="site-footer">
        <div className="footer-top">
          <MingleoLogo footer />
          <span className="footer-tagline">A little more together.</span>
          <div className="footer-links">
            <Link href="/discover">Discover</Link>
            <Link href="/creators">Creators</Link>
            <a href="#how-it-works">How it works</a>
            <a href="#for-companions">Earn online</a>
            <Link href="/escorts">Adult discovery</Link>
            <a href="#faq">FAQ</a>
            <a href="mailto:hello@mingleo.com">Contact</a>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© 2026 Mingleo. Made for real connection.</span>
          <span>Adults 18+ · Kindness required.</span>
          <a href="#top" onClick={(event) => { event.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Back to top ↑</a>
        </div>
      </footer>

      {authMode && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAuthMode(null); }}>
          <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
            <button className="modal-close" onClick={() => setAuthMode(null)} aria-label="Close"><X size={20} /></button>
            <div className="auth-mark"><MessageCircle size={21} /></div>
            <div className="eyebrow"><span className="eyebrow-line" /> {authMode === "join" ? "COME ON IN" : "GOOD TO SEE YOU AGAIN"}</div>
            <h2 id="auth-title">{authMode === "join" ? <>Make room for<br /><em>good company.</em></> : <>Pick up where<br /><em>you left off.</em></>}</h2>
            <p className="auth-subtitle">{authMode === "join" ? selectedRole === "member" ? "Create a free seeker account. You pay $5 when you start a conversation and do not earn from chats." : "Companion membership is KES 299 for six months. Payout terms for completed conversations are disclosed in your companion agreement." : "Sign in to find your conversations and community."}</p>
            <form onSubmit={submitAuth} className="auth-form">
              {authMode === "join" && <label>Your name<input name="displayName" placeholder="What should we call you?" autoComplete="name" required minLength={2} maxLength={50} /></label>}
              <label>Email address<input name="email" type="email" placeholder="you@example.com" autoComplete="email" required /></label>
              <label>Password<input name="password" type="password" placeholder={authMode === "join" ? "At least 10 characters" : "Your password"} autoComplete={authMode === "join" ? "new-password" : "current-password"} required minLength={authMode === "join" ? 10 : undefined} /></label>
              {authMode === "join" && <>
                <label>Your country<select name="country" value={selectedCountry} onChange={(event) => setSelectedCountry(event.target.value as CountryCode)}>{countries.filter((country) => selectedRole !== "companion" || country.code === "KE").map((country) => <option key={country.code} value={country.code}>{country.mark} {country.name}</option>)}</select></label>
                <label>I am<select name="gender" defaultValue="" required><option value="" disabled>Select</option><option value="male">Man</option><option value="female">Woman</option></select></label>
                <fieldset className="role-choices"><legend>I’d like to…</legend><label><input type="radio" name="role" value="member" checked={selectedRole === "member"} onChange={() => setSelectedRole("member")} /> Find good company</label><label><input type="radio" name="role" value="companion" checked={selectedRole === "companion"} onChange={() => { setSelectedRole("companion"); if (selectedCountry !== "KE") setSelectedCountry("KE"); }} /> Be a companion</label></fieldset>
                {selectedRole === "companion" && <>
                  <label>A little about you<textarea name="bio" placeholder="What makes you a good person to talk to?" required minLength={20} maxLength={240} rows={3} /></label>
                  <label>Your interests<input name="interests" placeholder="Music, food, football…" maxLength={160} /></label>
                </>}
                <label className="consent-label"><input name="ageConfirmed" type="checkbox" required /> I’m 18 or older and agree to Mingleo’s community rules.</label>
              </>}
              {authError && <p className="form-error" role="alert">{authError}</p>}
              <button className="button button-coral auth-submit" disabled={busy}>{busy ? "One moment…" : authMode === "join" ? "Create account & continue" : "Sign in"} <ArrowRight size={16} /></button>
            </form>
            <p className="auth-switch">{authMode === "join" ? "Already a member?" : "New to Mingleo?"} <button onClick={() => { setAuthError(""); setAuthMode(authMode === "join" ? "signin" : "join"); }}>{authMode === "join" ? "Sign in" : "Join us"}</button></p>
            {authMode === "join" && <p className="auth-terms"><LockKeyhole size={12} /> Hosted checkout is provided by IntaSend. We do not store card details.</p>}
          </section>
        </div>
      )}
    </main>
  );
}
