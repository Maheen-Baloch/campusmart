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
