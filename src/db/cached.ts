"use cache";
/**
 * Cached data layer (Cache Components). Every exported function is a `use cache` scope:
 *  - cacheLife   -> TIME-based revalidation (ISR window)
 *  - cacheTag    -> ON-DEMAND revalidation (revalidateTag / updateTag from Server Actions
 *                   and POST /api/revalidate)
 * Cached results are shared by all visitors, so nothing user-specific may ever be read here.
 * Arguments become part of the cache key, so callers pass normalised values.
 */
import { cacheLife, cacheTag } from "next/cache";
import { tags } from "@/lib/tags";
import { parseCatalogueParams, type CatalogueParams } from "@/lib/validation";
import {
  queryAllCategories,
  queryCatalogue,
  queryCategoryPage,
  queryProductDetail,
  queryTopCategories,
  queryVendorBySlug,
  queryVendors,
  querySitemapData,
} from "./queries/catalogue";

/** 60 s revalidate window, kept for a day before it must be rebuilt synchronously. */
const MINUTE = { stale: 60, revalidate: 60, expire: 86_400 } as const;
const HOURS = { stale: 300, revalidate: 3600, expire: 86_400 } as const;

export async function getHomeData() {
  cacheLife(MINUTE);
  cacheTag(tags.home, tags.products, tags.categories);
  const [featured, categories] = await Promise.all([
    queryCatalogue(parseCatalogueParams({}, { limit: 8 })),
    queryTopCategories(),
  ]);
  return { featured: featured.items, categories };
}

export async function getCatalogue(params: CatalogueParams) {
  cacheLife(MINUTE);
  cacheTag(tags.products);
  return queryCatalogue(params);
}

export async function getProduct(id: number) {
  cacheLife(MINUTE);
  cacheTag(tags.products, tags.product(id));
  return queryProductDetail(id);
}

export async function getVendorDirectory() {
  cacheLife(MINUTE);
  cacheTag(tags.vendors);
  return queryVendors();
}

export async function getVendorPage(slug: string) {
  cacheLife(MINUTE);
  cacheTag(tags.vendors, tags.vendor(slug), tags.products);
  const vendor = await queryVendorBySlug(slug);
  if (!vendor) return null;
  const catalogue = await queryCatalogue(parseCatalogueParams({}, { limit: 24 }), { vendorSlug: slug });
  return { vendor, products: catalogue.items, total: catalogue.total };
}

export async function getCategoryData(path: string) {
  cacheLife(MINUTE);
  cacheTag(tags.categories, tags.category(path), tags.products);
  const page = await queryCategoryPage(path);
  if (!page) return null;
  const catalogue = await queryCatalogue(parseCatalogueParams({ category: path }, { limit: 24 }));
  return { ...page, products: catalogue.items, total: catalogue.total };
}

export async function getCategoryOptions() {
  cacheLife(HOURS);
  cacheTag(tags.categories);
  return queryAllCategories();
}

export async function getSitemapData() {
  cacheLife(HOURS);
  cacheTag(tags.products, tags.vendors, tags.categories);
  return querySitemapData();
}
