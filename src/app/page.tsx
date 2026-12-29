import type { Metadata } from "next";
import HomeClient from "@/components/HomeClient";
import { getCommunitySpotlight, getDiscoverableCreators } from "@/lib/creators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const siteUrl = (() => {
  try {
    return new URL(process.env.APP_URL ?? "https://mingleo.com").origin;
  } catch {
    return "https://mingleo.com";
  }
})();

export const metadata: Metadata = {
  title: "Mingleo — Earn Money Online in Kenya & Find Good Company",
  description:
    "Discover real ways to earn money online in Kenya. Become a companion or content creator on Mingleo — all you need is a phone and a ring light to start earning from home.",
  alternates: { canonical: "/" },
};

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      name: "Mingleo",
      url: siteUrl,
      email: "hello@mingleo.com",
      areaServed: ["KE", "NG", "US", "GB", "NL", "DE", "PT", "UG", "TZ"],
    },
    {
      "@type": "WebSite",
      name: "Mingleo",
      url: siteUrl,
      description:
        "Earn money online in Kenya as a companion or creator. All you need is a phone and a ring light.",
    },
    {
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "How can I earn money online in Kenya with Mingleo?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Mingleo offers two simple ways to earn money in Kenya from home: join as a paid companion for one-to-one conversations, or publish view-once photo and video content as a creator. All you need is a smartphone, a calm space, and a ring light to look your best.",
          },
        },
        {
          "@type": "Question",
          name: "How do companions and creators get paid?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Companion earnings are recorded after both people mark a conversation complete, and creator earnings are recorded after each paid unlock. Exact earning rates and payout terms are disclosed in your signed contract or agreement. Payouts are processed once your available balance reaches at least KES 1,500.",
          },
        },
        {
          "@type": "Question",
          name: "How do creators get discovered?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Once you enable your creator profile and publish at least one post, your public creator profile automatically appears on the home page, Discover, and the Creators directory.",
          },
        },
      ],
    },
  ],
};

export default async function HomePage() {
  let creators: {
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
  }[] = [];
  let spotlight: Awaited<ReturnType<typeof getCommunitySpotlight>> = [];

  try {
    creators = (await getDiscoverableCreators(4)).map((creator) => ({
      id: creator.id,
      name: creator.name,
      country: creator.country,
      city: creator.city,
      bio: creator.bio,
      interests: creator.interests,
      postCount: creator.postCount,
      startingPriceKes: creator.startingPriceKes,
      hasAvatar: creator.hasAvatar,
      smileVerified: creator.smileVerified,
    }));
    spotlight = await getCommunitySpotlight(4);
  } catch (error) {
    console.error("HomePage database query failed:", error);
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <HomeClient initialCreators={creators} initialSpotlight={spotlight} />
    </>
  );
}
