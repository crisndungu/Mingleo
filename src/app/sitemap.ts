import type { MetadataRoute } from "next";
import { getDiscoverableCreators } from "@/lib/creators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const baseUrl = (() => {
  try {
    return new URL(process.env.APP_URL ?? "https://mingleo.com").origin;
  } catch {
    return "https://mingleo.com";
  }
})();

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const creators = await getDiscoverableCreators();
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${baseUrl}/creators`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/discover`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.8,
    },
  ];

  const creatorRoutes: MetadataRoute.Sitemap = creators.map((creator) => ({
    url: `${baseUrl}/creators/${creator.id}`,
    lastModified: new Date(creator.latestPostAt.replace(" ", "T") + "Z"),
    changeFrequency: "weekly",
    priority: 0.7,
  }));

  return [...staticRoutes, ...creatorRoutes];
}
