import type { MetadataRoute } from "next";

const baseUrl = (() => {
  try {
    return new URL(process.env.APP_URL ?? "https://mingleo.com").origin;
  } catch {
    return "https://mingleo.com";
  }
})();

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/creators", "/discover"],
      disallow: ["/api/", "/dashboard", "/inbox", "/settings/", "/escorts"],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
