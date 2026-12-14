import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: "https://frostkey.org", changeFrequency: "weekly", priority: 1 },
    { url: "https://frostkey.org/app", changeFrequency: "weekly", priority: 0.9 },
    { url: "https://frostkey.org/vault", changeFrequency: "weekly", priority: 0.7 },
  ];
}
