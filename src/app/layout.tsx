import type { Metadata } from "next";
import "./globals.css";

const siteUrl = (() => {
  try {
    return new URL(process.env.APP_URL ?? "https://mingleo.com").origin;
  } catch {
    return "https://mingleo.com";
  }
})();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Mingleo — Earn Money Online in Kenya & Find Good Company",
    template: "%s | Mingleo",
  },
  description:
    "Looking for ways to earn money online in Kenya? Become a content creator or companion on Mingleo — all you need is a phone and a ring light to start earning from home.",
  keywords: [
    "earn money in Kenya",
    "ways to earn money online",
    "earn money online in Kenya",
    "all you need is a ring light",
    "content creator Kenya",
    "make money from home Kenya",
    "online jobs in Kenya",
    "side hustle Kenya",
    "paid companion Kenya",
    "Mingleo",
  ],
  applicationName: "Mingleo",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_KE",
    siteName: "Mingleo",
    url: "/",
    title: "Mingleo — Earn Money Online in Kenya & Find Good Company",
    description:
      "Ways to earn money online in Kenya as a creator or companion. All you need is a phone and a ring light — meet thoughtful people and grow your income on your terms.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Mingleo — Earn Money Online in Kenya & Find Good Company",
    description:
      "Become a creator or companion in Kenya. All you need is a phone and a ring light to start earning online from home.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
