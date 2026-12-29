export const countries = [
  { code: "KE", name: "Kenya", currency: "KES", mark: "🇰🇪" },
  { code: "NG", name: "Nigeria", currency: "NGN", mark: "🇳🇬" },
  { code: "UG", name: "Uganda", currency: "UGX", mark: "🇺🇬" },
  { code: "TZ", name: "Tanzania", currency: "TZS", mark: "🇹🇿" },
  { code: "US", name: "United States", currency: "USD", mark: "🇺🇸" },
] as const;

export type CountryCode = (typeof countries)[number]["code"];
export type MemberRole = "member" | "companion";

export const companions = [
  {
    id: "amara",
    name: "Amara",
    age: 27,
    country: "Kenya",
    city: "Nairobi",
    intro: "Good listener, amateur baker, always up for a proper chat.",
    interests: ["Slow mornings", "Music", "Food"],
    color: "rose",
    initials: "AM",
    online: true,
  },
  {
    id: "tomi",
    name: "Tomi",
    age: 30,
    country: "Nigeria",
    city: "Lagos",
    intro: "Here for the little stories that make an ordinary day.",
    interests: ["Books", "Culture", "Laughs"],
    color: "gold",
    initials: "TO",
    online: true,
  },
  {
    id: "nala",
    name: "Nala",
    age: 25,
    country: "Tanzania",
    city: "Dar es Salaam",
    intro: "Thoughtful conversations, beach walks, and plenty of curiosity.",
    interests: ["Travel", "Nature", "Podcasts"],
    color: "sage",
    initials: "NA",
    online: false,
  },
  {
    id: "josh",
    name: "Josh",
    age: 29,
    country: "Uganda",
    city: "Kampala",
    intro: "A friendly face for a catch-up, a laugh, or a fresh perspective.",
    interests: ["Football", "Cooking", "Films"],
    color: "blue",
    initials: "JO",
    online: true,
  },
] as const;

