export const countries = [
  { code: "KE", name: "Kenya", currency: "KES", mark: "🇰🇪" },
  { code: "NG", name: "Nigeria", currency: "NGN", mark: "🇳🇬" },
  { code: "US", name: "United States", currency: "USD", mark: "🇺🇸" },
  { code: "GB", name: "United Kingdom", currency: "GBP", mark: "🇬🇧" },
  { code: "NL", name: "Netherlands", currency: "EUR", mark: "🇳🇱" },
  { code: "DE", name: "Germany", currency: "EUR", mark: "🇩🇪" },
  { code: "PT", name: "Portugal", currency: "EUR", mark: "🇵🇹" },
  { code: "UG", name: "Uganda", currency: "UGX", mark: "🇺🇬" },
  { code: "TZ", name: "Tanzania", currency: "TZS", mark: "🇹🇿" },
] as const;

export const openCountries = ["KE", "NG", "US", "GB"] as const;

export type CountryCode = (typeof countries)[number]["code"];
export type MemberRole = "member" | "companion";

export const companions = [
  {
    id: "clara",
    name: "Clara",
    age: 28,
    country: "USA",
    city: "Austin",
    intro: "Easygoing listener, coffee lover, and always happy to share a proper chat.",
    interests: ["Coffee", "Music", "Road trips"],
    color: "rose",
    initials: "CL",
    photo: "/images/profiles/clara-usa.jpg",
    online: true,
  },
  {
    id: "sanne",
    name: "Sanne",
    age: 26,
    country: "Netherlands",
    city: "Amsterdam",
    intro: "Canal walks, cozy evenings, and the little stories that make an ordinary day.",
    interests: ["Books", "Design", "Cycling"],
    color: "gold",
    initials: "SA",
    photo: "/images/profiles/sanne-nl.jpg",
    online: true,
  },
  {
    id: "lukas",
    name: "Lukas",
    age: 30,
    country: "Germany",
    city: "Berlin",
    intro: "A friendly voice for a catch-up, a laugh, or a thoughtful late-afternoon talk.",
    interests: ["Cinema", "Cooking", "Vinyl"],
    color: "sage",
    initials: "LU",
    photo: "/images/profiles/lukas-de.jpg",
    online: false,
  },
  {
    id: "sofia",
    name: "Sofia",
    age: 27,
    country: "Portugal",
    city: "Lisbon",
    intro: "Sunny mornings, curious questions, and warm conversation without the rush.",
    interests: ["Travel", "Food", "Podcasts"],
    color: "blue",
    initials: "SO",
    photo: "/images/profiles/sofia-pt.jpg",
    online: true,
  },
] as const;
