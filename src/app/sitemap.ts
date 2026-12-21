import type { MetadataRoute } from "next";
import { getSitemapData } from "@/db/cached";

const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const data = await getSitemapData();
  return [
    { url: `${site}/`, changeFrequency: "daily", priority: 1 },
    { url: `${site}/products`, changeFrequency: "hourly", priority: 0.9 },
    { url: `${site}/vendors`, changeFrequency: "daily", priority: 0.6 },
    { url: `${site}/help`, changeFrequency: "monthly", priority: 0.3 },
    ...data.categories.map((p) => ({ url: `${site}/categories/${p}`, changeFrequency: "daily" as const, priority: 0.7 })),
    ...data.vendors.map((s) => ({ url: `${site}/vendors/${s}`, changeFrequency: "daily" as const, priority: 0.5 })),
    ...data.products.map((p) => ({ url: `${site}/products/${p.id}`, lastModified: p.updatedAt, changeFrequency: "daily" as const, priority: 0.8 })),
  ];
}
