import "./_env";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import bcrypt from "bcryptjs";
import * as s from "../src/db/schema";
import { slugify } from "../src/lib/slug";
import { TREE, kindBySlug, shopTheme, type Node } from "./_catalog";

/**
 * Seed script: 50 vendors, 500 users, ~100 categories-tree nodes, 2,000 products,
 * 5,000 orders (+items), reviews and wishlists. Deterministic (fixed PRNG seed) so the
 * numbers in the report are reproducible.   Usage: npm run db:seed
 * Demo logins (password: Password123!): admin@campusmart.test, vendor1@campusmart.test, buyer1@campusmart.test
 */
const PASSWORD = "Password123!";
const N = { vendors: 50, users: 500, products: 2000, orders: 5000 };

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(337);
const int = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
const pick = <T,>(a: readonly T[]): T => a[Math.floor(rand() * a.length)];
const chunk = <T,>(a: T[], n: number): T[][] => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000 - int(0, 86_000_000));

const MODS = ["Used", "Brand new", "Lightly used", "Premium", "Budget", "Compact", "Classic", "Pro", "Deluxe", "Student edition", "Like-new", "Imported"];
const FIRST = ["Ali", "Sara", "Ahmed", "Fatima", "Hassan", "Ayesha", "Usman", "Zainab", "Bilal", "Hira", "Omar", "Maryam", "Hamza", "Noor", "Talha", "Iqra", "Saad", "Mahnoor", "Danish", "Laiba", "Faizan", "Anum", "Raza", "Sana", "Imran", "Rabia"];
const LAST = ["Khan", "Ahmed", "Raza", "Malik", "Sheikh", "Qureshi", "Siddiqui", "Hussain", "Baig", "Ansari", "Farooq", "Mirza", "Javed", "Butt", "Chaudhry"];
const VENDOR_NAMES = ["Campus Electronics", "Student Bookstore", "Campus Fashion"];
const VENDOR_B = ["Corner", "Society", "Hub", "Mart", "Shop", "Exchange", "Depot", "Collective", "Point", "Store"];
const CONDITIONS = ["New", "Like New", "Good", "Fair"];
const REVIEW_BODIES = [
  "Exactly as described and the vendor was quick to respond.",
  "Good value for the price. Would buy again.",
  "Condition was better than I expected. Handover was smooth.",
  "Decent quality, a few small scratches but nothing serious.",
  "Great for my semester. Highly recommended seller.",
  "Arrived on time and works perfectly.",
  "Slightly overpriced but the quality is good.",
  "Not exactly what I hoped for, but the vendor was honest about the condition.",
];

async function main() {
  const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error("Set DATABASE_URL in .env.local");
  const pool = new Pool({ connectionString: url, max: 4 });
  const db = drizzle(pool);
  const t0 = Date.now();

  console.log("Resetting tables…");
  await db.execute(sql`TRUNCATE order_items, orders, reviews, wishlist_items, product_images, products, categories, vendors, users RESTART IDENTITY CASCADE`);

  const passwordHash = await bcrypt.hash(PASSWORD, 10); // one hash shared by all seed users (fast)

  // ---- users: 1 admin, 50 vendor owners, rest buyers ----
  const userRows: (typeof s.users.$inferInsert)[] = [];
  userRows.push({ email: "admin@campusmart.test", passwordHash, name: "Platform Admin", role: "admin" });
  for (let i = 1; i <= N.vendors; i++) userRows.push({ email: `vendor${i}@campusmart.test`, passwordHash, name: `${pick(FIRST)} ${pick(LAST)}`, role: "vendor" });
  const buyerCount = N.users - userRows.length;
  for (let i = 1; i <= buyerCount; i++) userRows.push({ email: `buyer${i}@campusmart.test`, passwordHash, name: `${pick(FIRST)} ${pick(LAST)}`, role: "buyer", createdAt: daysAgo(int(1, 200)) });
  const insertedUsers = [];
  for (const c of chunk(userRows, 500)) insertedUsers.push(...(await db.insert(s.users).values(c).returning({ id: s.users.id, role: s.users.role })));
  const vendorOwnerIds = insertedUsers.filter((u) => u.role === "vendor").map((u) => u.id);
  const buyerIds = insertedUsers.filter((u) => u.role === "buyer").map((u) => u.id);

  // ---- vendors ----
  const usedSlugs = new Set<string>();
  const vendorRows: (typeof s.vendors.$inferInsert)[] = vendorOwnerIds.map((ownerId, i) => {
    const theme = shopTheme(i); // shop #i has its own storefront picture: /vendors/shop-<i>.webp
    let name = VENDOR_NAMES[i] ?? `${pick(theme.words)} ${pick(VENDOR_B)}`;
    while (usedSlugs.has(slugify(name))) name = `${pick(theme.words)} ${pick(VENDOR_B)} ${int(2, 99)}`;
    const slug = slugify(name);
    usedSlugs.add(slug);
    const status = i >= N.vendors - 2 ? "pending" : i >= N.vendors - 4 ? "suspended" : "approved";
    const blurb: Record<string, string> = {
      tech: "gadgets, laptops and accessories", books: "textbooks, notes and study guides", fashion: "bags, hoodies and campus wear",
      sports: "cricket, football and fitness gear", stationery: "notebooks, pens and art supplies", hostel: "kitchen, bedding and room essentials",
    };
    return { ownerId, slug, name, description: `${name}: student-run seller of ${blurb[theme.key]}.`, imageUrl: `/vendors/shop-${i + 1}.webp`, status };
  });
  const vendors = await db.insert(s.vendors).values(vendorRows).returning({ id: s.vendors.id, status: s.vendors.status });
  const approvedVendorIds = vendors.filter((v) => v.status === "approved").map((v) => v.id);
  const allVendorIds = vendors.map((v) => v.id);

  // ---- categories ----
  type Leaf = { id: number; node: Node; img: string };
  const leaves: Leaf[] = [];
  async function insertNode(node: Node, parent: { id: number; path: string } | null, topImg: string) {
    const slug = slugify(node.name);
    const path = parent ? `${parent.path}/${slug}` : slug;
    const [row] = await db.insert(s.categories).values({ parentId: parent?.id ?? null, slug, name: node.name, path }).returning({ id: s.categories.id });
    if (node.items) leaves.push({ id: row.id, node, img: topImg });
    for (const child of node.children ?? []) await insertNode(child, { id: row.id, path }, topImg);
  }
  for (const top of TREE) await insertNode(top, null, top.img ?? "notebook");
  const catCount = (await db.execute(sql`SELECT count(*)::int AS n FROM categories`)).rows[0].n;

  // ---- products ----
  const kinds = kindBySlug();
  type P = typeof s.products.$inferInsert;
  const productRows: P[] = [];
  const imageFor: string[][] = [];
  for (let i = 0; i < N.products; i++) {
    const leaf = pick(leaves);
    const noun = pick(leaf.node.items!);
    const mod = rand() < 0.7 ? pick(MODS) : "";
    const edition = leaf.node.name.includes("Book") || leaf.id % 3 === 0 && rand() < 0.3 ? ` (${int(1, 6)}th ed.)` : "";
    const [min, max] = leaf.node.price!;
    const priceRupees = Math.max(50, Math.round((min + rand() * rand() * (max - min)) / 50) * 50);
    const vendorId = rand() < 0.35 ? pick(approvedVendorIds.slice(0, 3)) : pick(rand() < 0.93 ? approvedVendorIds : allVendorIds);
    const created = daysAgo(int(0, 180));
    productRows.push({
      vendorId,
      categoryId: leaf.id,
      title: `${mod ? mod + " " : ""}${noun}${edition}`.trim().replace(/^./, (c) => c.toUpperCase()),
      description: `${noun} in ${pick(CONDITIONS).toLowerCase()} condition. Available for pickup on campus. Message the vendor for bulk or bundle deals.`,
      condition: pick(CONDITIONS),
      priceCents: priceRupees * 100,
      stock: rand() < 0.08 ? 0 : rand() < 0.04 ? 1 : int(2, 30),
      status: rand() < 0.9 ? "published" : "draft",
      createdAt: created,
      updatedAt: created,
    });
    imageFor.push([slugify(noun)]);
  }
  const productIds: number[] = [];
  for (const c of chunk(productRows, 500)) productIds.push(...(await db.insert(s.products).values(c).returning({ id: s.products.id })).map((r) => r.id));

  const imgRows: (typeof s.productImages.$inferInsert)[] = [];
  productIds.forEach((id, i) => {
    const [slug] = imageFor[i];
    if (!kinds.has(slug)) throw new Error(`No picture defined for "${slug}"`);
    imgRows.push({ productId: id, url: `/products/${slug}.webp`, position: 0 });
    if (rand() < 0.6) imgRows.push({ productId: id, url: `/products/${slug}-b.webp`, position: 1 }); // second view
  });
  for (const c of chunk(imgRows, 1000)) await db.insert(s.productImages).values(c);

  // ---- orders ----
  const sellable = productIds
    .map((id, i) => ({ id, price: productRows[i].priceCents, ok: productRows[i].status === "published" }))
    .filter((p) => p.ok);
  const statuses = ["completed", "completed", "completed", "completed", "completed", "completed", "confirmed", "reserved", "reserved", "cancelled", "cancelled"] as const;
  type O = typeof s.orders.$inferInsert;
  const orderRows: O[] = [];
  const itemPlan: { productId: number; quantity: number; price: number }[][] = [];
  for (let i = 0; i < N.orders; i++) {
    const lines = Array.from({ length: rand() < 0.25 ? 2 : 1 }, () => {
      const p = pick(sellable);
      return { productId: p.id, quantity: int(1, 3), price: p.price };
    });
    const created = daysAgo(int(0, 150));
    orderRows.push({ buyerId: pick(buyerIds), status: pick(statuses), totalCents: lines.reduce((t, l) => t + l.price * l.quantity, 0), createdAt: created, updatedAt: created });
    itemPlan.push(lines);
  }
  const orderIds: number[] = [];
  for (const c of chunk(orderRows, 1000)) orderIds.push(...(await db.insert(s.orders).values(c).returning({ id: s.orders.id })).map((r) => r.id));
  const itemRows: (typeof s.orderItems.$inferInsert)[] = [];
  const reviewCandidates = new Map<string, { productId: number; userId: number }>();
  orderIds.forEach((orderId, i) => {
    for (const l of itemPlan[i]) {
      itemRows.push({ orderId, productId: l.productId, quantity: l.quantity, unitPriceCents: l.price });
      if (orderRows[i].status === "completed") reviewCandidates.set(`${l.productId}:${orderRows[i].buyerId}`, { productId: l.productId, userId: orderRows[i].buyerId });
    }
  });
  for (const c of chunk(itemRows, 1500)) await db.insert(s.orderItems).values(c);

  // ---- reviews (only for completed orders, one per product+user) ----
  const reviewRows: (typeof s.reviews.$inferInsert)[] = [];
  for (const r of reviewCandidates.values()) {
    if (rand() > 0.55) continue;
    reviewRows.push({ productId: r.productId, userId: r.userId, rating: pick([3, 4, 4, 5, 5, 5, 2, 1]), body: pick(REVIEW_BODIES), createdAt: daysAgo(int(0, 120)) });
  }
  for (const c of chunk(reviewRows, 1500)) await db.insert(s.reviews).values(c);

  // ---- wishlists ----
  const wish = new Map<string, { userId: number; productId: number }>();
  while (wish.size < 2500) {
    const userId = pick(buyerIds), productId = pick(sellable).id;
    wish.set(`${userId}:${productId}`, { userId, productId });
  }
  for (const c of chunk([...wish.values()], 2000)) await db.insert(s.wishlistItems).values(c);

  await db.execute(sql`ANALYZE`);
  const counts = (await db.execute(sql`
    SELECT (SELECT count(*) FROM users)::int users, (SELECT count(*) FROM vendors)::int vendors,
           (SELECT count(*) FROM categories)::int categories, (SELECT count(*) FROM products)::int products,
           (SELECT count(*) FROM orders)::int orders, (SELECT count(*) FROM order_items)::int order_items,
           (SELECT count(*) FROM reviews)::int reviews, (SELECT count(*) FROM wishlist_items)::int wishlist`)).rows[0];
  console.log(`✔ seeded in ${((Date.now() - t0) / 1000).toFixed(1)}s`, counts, `(${catCount} category nodes)`);
  console.log(`  Demo logins (password ${PASSWORD}): admin@campusmart.test | vendor1@campusmart.test | buyer1@campusmart.test`);
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
