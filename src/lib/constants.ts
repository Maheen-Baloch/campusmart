export const CONDITIONS = ["New", "Like New", "Good", "Fair"] as const;
export const SORTS = ["newest", "price_asc", "price_desc"] as const;
export type Sort = (typeof SORTS)[number];
