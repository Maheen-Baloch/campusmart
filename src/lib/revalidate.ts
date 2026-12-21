import { revalidateTag, updateTag } from "next/cache";
import { tags } from "./tags";

type Target = { productId?: number; vendorSlug?: string; categoryPath?: string };

/**
 * Invalidates every cache entry affected by a product/vendor change. Call from Server Actions.
 *  - "now":  updateTag  -> expires immediately (read-your-own-writes). Used by "Publish now".
 *  - "swr":  revalidateTag(tag, "max") -> stale-while-revalidate; visitors get the old page
 *            instantly while a fresh one is built, so changes appear within the revalidate window.
 */
export function invalidateCatalogue(target: Target, mode: "now" | "swr" = "swr"): void {
  const list: string[] = [tags.products, tags.home];
  if (target.productId) list.push(tags.product(target.productId));
  if (target.vendorSlug) list.push(tags.vendor(target.vendorSlug), tags.vendors);
  if (target.categoryPath) {
    // Invalidate the category and each of its ancestors ("books/engineering/x" -> books, books/engineering, ...).
    const parts = target.categoryPath.split("/");
    for (let i = 1; i <= parts.length; i++) list.push(tags.category(parts.slice(0, i).join("/")));
    list.push(tags.categories);
  }
  for (const tag of new Set(list)) {
    if (mode === "now") updateTag(tag);
    else revalidateTag(tag, "max");
  }
}
