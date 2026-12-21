/**
 * Plain constants shared by Client Components and the Zod schemas.
 *
 * Kept in their own module on purpose: `lib/validation.ts` imports Zod, and a Client Component that
 * imported even one constant from it pulled all of Zod into the browser bundle (about 25 KB gzip on
 * the vendor product form). See docs/REPORT.md section 6.6.
 */
export const CONDITIONS = ["New", "Like New", "Good", "Fair"] as const;
export const SORTS = ["newest", "price_asc", "price_desc"] as const;
export type Sort = (typeof SORTS)[number];
