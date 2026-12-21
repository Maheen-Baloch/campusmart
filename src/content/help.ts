/** Help-centre articles. Static content -> the /help routes are pre-built (SSG). */
export type HelpArticle = { slug: string; section: string; title: string; summary: string; body: string[] };

export const helpArticles: HelpArticle[] = [
  {
    slug: "orders/refunds",
    section: "Orders",
    title: "Orders and Refunds",
    summary: "How reservations become orders and what to do if something goes wrong.",
    body: [
      "Every reservation creates an order with the status Reserved. The vendor then confirms it, and once you have collected your item they mark it Completed.",
      "You can cancel a reservation yourself while it is still Reserved. Cancelling puts the item back in stock straight away.",
      "Once an order is Confirmed or Completed, contact the vendor from their storefront page to arrange a return or refund. Refunds are agreed between buyer and vendor; CampusMart administrators can step in if you cannot reach an agreement.",
    ],
  },
  {
    slug: "orders/tracking",
    section: "Orders",
    title: "Tracking your orders",
    summary: "Where to see the status of everything you have reserved.",
    body: [
      "Open My Account and choose My Orders. Each order shows its current status, the items and the total.",
      "Select View Details to open a single order. Only you can see your orders; links shared with anyone else will show a not-found page.",
    ],
  },
  {
    slug: "buying/reservations",
    section: "Buying",
    title: "Buying and Reservations",
    summary: "Reserve an item in a few clicks.",
    body: [
      "Browse or search the catalogue, open a product and press Reserve. If you are not logged in you will be asked to log in first and then brought straight back to the product.",
      "Stock is checked at the moment you reserve. If another buyer reserves the last unit a split second before you, you will see a clear message and nothing is charged or held.",
    ],
  },
  {
    slug: "buying/reviews",
    section: "Buying",
    title: "Writing a review",
    summary: "Share your experience once you have collected an item.",
    body: [
      "You can review a product after you have a Completed order for it. You can write one review per product.",
      "Reviews that break the community rules can be removed by an administrator.",
    ],
  },
  {
    slug: "selling/products",
    section: "Selling",
    title: "Selling Products",
    summary: "List products and keep your storefront up to date.",
    body: [
      "Register as a vendor and wait for an administrator to approve your store. Once approved, open the vendor dashboard and choose New product.",
      "Add up to five photos (JPEG, PNG or WebP, 2 MB each), set a price and stock level and publish. Edits appear in the public catalogue within a minute. Use Publish now to make a change visible immediately.",
    ],
  },
  {
    slug: "selling/orders",
    section: "Selling",
    title: "Managing incoming orders",
    summary: "Confirm, complete or cancel reservations.",
    body: [
      "New reservations appear under Orders in your vendor dashboard. Confirm an order to tell the buyer you are holding it, and mark it Completed after hand-over.",
      "Cancelling an order returns the stock to your listing automatically.",
    ],
  },
  {
    slug: "account/security",
    section: "Account",
    title: "Account security",
    summary: "Keeping your CampusMart account safe.",
    body: [
      "Use a password of at least eight characters that includes a letter and a number. We store only a salted hash of your password, never the password itself.",
      "Sessions last seven days and are stored in a secure, HTTP-only cookie. Log out on shared computers.",
    ],
  },
];

export function findArticle(slug: string): HelpArticle | undefined {
  return helpArticles.find((a) => a.slug === slug);
}

export function articlesBySection(): { section: string; articles: HelpArticle[] }[] {
  const map = new Map<string, HelpArticle[]>();
  for (const a of helpArticles) map.set(a.section, [...(map.get(a.section) ?? []), a]);
  return [...map].map(([section, articles]) => ({ section, articles }));
}
