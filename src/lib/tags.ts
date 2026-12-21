/** Central place for cache-tag names so reads (cacheTag) and writes (revalidate) never drift. */
export const tags = {
  products: "products",
  product: (id: number | string) => `product:${id}`,
  vendors: "vendors",
  vendor: (slug: string) => `vendor:${slug}`,
  categories: "categories",
  category: (path: string) => `category:${path}`,
  home: "home",
  help: "help",
} as const;
