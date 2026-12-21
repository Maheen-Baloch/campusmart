import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { decodeCursor, encodeCursor } from "@/lib/cursor";
import type { CatalogueParams } from "@/lib/validation";

/* ------------------------------------------------------------------------------------------
 * Public catalogue queries (uncached "cores"). The cached wrappers live in ../cached.ts.
 * Every value reaches Postgres as a bound parameter via the `sql` tag: no string-built SQL.
 * ---------------------------------------------------------------------------------------- */

export type ProductCard = {
  id: number;
  title: string;
  priceCents: number;
  condition: string;
  categoryName: string;
  categoryPath: string;
  vendorName: string;
  vendorSlug: string;
  image: string | null;
  avgRating: number | null;
  reviewCount: number;
};

export type CatalogueResult = {
  items: ProductCard[];
  total: number;
  hasNext: boolean;
  hasPrev: boolean;
  nextCursor: string | null;
  prevCursor: string | null;
};

type Extra = { vendorSlug?: string };

export function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

const TS_KEY = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;

function filters(p: CatalogueParams, extra: Extra): SQL[] {
  const w: SQL[] = [sql`p.status = 'published'`];
  // Every word must appear in the title (AND). Each word is a trigram-indexable ILIKE.
  for (const word of p.q.split(" ").filter(Boolean).slice(0, 6)) {
    w.push(sql`p.title ILIKE ${"%" + escapeLike(word) + "%"}`);
  }
  if (p.category) {
    w.push(
      sql`p.category_id IN (SELECT id FROM categories WHERE path = ${p.category} OR path LIKE ${p.category + "/%"})`,
    );
  }
  if (p.minCents !== null) w.push(sql`p.price_cents >= ${p.minCents}`);
  if (p.maxCents !== null) w.push(sql`p.price_cents <= ${p.maxCents}`);
  if (extra.vendorSlug) w.push(sql`v.slug = ${extra.vendorSlug}`);
  return w;
}

const CARD_SELECT = sql`
  p.id, p.title, p.price_cents AS "priceCents", p.condition,
  to_char(p.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "createdKey",
  c.name AS "categoryName", c.path AS "categoryPath",
  v.name AS "vendorName", v.slug AS "vendorSlug",
  img.url AS image,
  r.avg_rating AS "avgRating", coalesce(r.review_count, 0)::int AS "reviewCount"`;

/**
 * One statement returns the vendor name, category, first image and rating aggregate for every
 * card (JOINs + LATERAL subqueries). The naive version fetched these per product with
 * separate queries (1 + 3N queries); see scripts/n-plus-one.ts for the measured difference.
 */
const CARD_FROM = sql`
  FROM products p
  JOIN vendors v ON v.id = p.vendor_id AND v.status = 'approved'
  JOIN categories c ON c.id = p.category_id
  LEFT JOIN LATERAL (
    SELECT url FROM product_images WHERE product_id = p.id ORDER BY position, id LIMIT 1
  ) img ON true
  LEFT JOIN LATERAL (
    SELECT round(avg(rating), 2)::float8 AS avg_rating, count(*)::int AS review_count
    FROM reviews WHERE product_id = p.id
  ) r ON true`;

type Row = ProductCard & { createdKey: string };

export async function queryCatalogue(p: CatalogueParams, extra: Extra = {}): Promise<CatalogueResult> {
  const where = filters(p, extra);
  const base = sql.join(where, sql` AND `);

  // ---- total (same filters, no keyset condition, no lateral joins) ----
  const countQuery = db.execute<{ total: number }>(sql`
    SELECT count(*)::int AS total
    FROM products p
    JOIN vendors v ON v.id = p.vendor_id AND v.status = 'approved'
    WHERE ${base}`);

  // ---- keyset condition ----
  let cursor = decodeCursor(p.cursor);
  if (cursor) {
    const valid = p.sort === "newest" ? typeof cursor.v === "string" && TS_KEY.test(cursor.v) : Number.isInteger(cursor.v);
    if (!valid) cursor = null;
  }
  const naturalDesc = p.sort !== "price_asc";
  const goingBack = p.dir === "prev" && cursor !== null;
  const orderDesc = goingBack ? !naturalDesc : naturalDesc;
  const col = p.sort === "newest" ? sql`p.created_at` : sql`p.price_cents`;
  const keyed: SQL[] = [...where];
  if (cursor) {
    const keyVal = p.sort === "newest" ? sql`${String(cursor.v)}::timestamptz` : sql`${Number(cursor.v)}::int`;
    keyed.push(orderDesc ? sql`(${col}, p.id) < (${keyVal}, ${cursor.id})` : sql`(${col}, p.id) > (${keyVal}, ${cursor.id})`);
  }
  const dir = orderDesc ? sql`DESC` : sql`ASC`;

  const rowsQuery = db.execute<Row>(sql`
    SELECT ${CARD_SELECT}
    ${CARD_FROM}
    WHERE ${sql.join(keyed, sql` AND `)}
    ORDER BY ${col} ${dir}, p.id ${dir}
    LIMIT ${p.limit + 1}`);

  const [countRes, rowsRes] = await Promise.all([countQuery, rowsQuery]);
  let rows = rowsRes.rows;
  const more = rows.length > p.limit;
  if (more) rows = rows.slice(0, p.limit);
  if (goingBack) rows.reverse();

  const keyOf = (r: Row) => encodeCursor({ v: p.sort === "newest" ? r.createdKey : r.priceCents, id: r.id });
  const hasNext = goingBack ? true : more;
  const hasPrev = goingBack ? more : cursor !== null;

  return {
    items: rows.map((r) => ({ id: r.id, title: r.title, priceCents: r.priceCents, condition: r.condition, categoryName: r.categoryName, categoryPath: r.categoryPath, vendorName: r.vendorName, vendorSlug: r.vendorSlug, image: r.image, avgRating: r.avgRating, reviewCount: r.reviewCount })),
    total: countRes.rows[0]?.total ?? 0,
    hasNext,
    hasPrev,
    nextCursor: rows.length && hasNext ? keyOf(rows[rows.length - 1]) : null,
    prevCursor: rows.length && hasPrev ? keyOf(rows[0]) : null,
  };
}

/* ---------------------------------- single product ---------------------------------- */

export type ProductDetail = {
  id: number;
  title: string;
  description: string;
  condition: string;
  priceCents: number;
  categoryName: string;
  categoryPath: string;
  vendorName: string;
  vendorSlug: string;
  images: string[];
  avgRating: number | null;
  reviewCount: number;
  updatedAt: string;
};

export async function queryProductDetail(id: number): Promise<ProductDetail | null> {
  const res = await db.execute<ProductDetail>(sql`
    SELECT p.id, p.title, p.description, p.condition, p.price_cents AS "priceCents",
           c.name AS "categoryName", c.path AS "categoryPath",
           v.name AS "vendorName", v.slug AS "vendorSlug",
           (SELECT coalesce(json_agg(url ORDER BY position, id), '[]'::json)
              FROM product_images WHERE product_id = p.id) AS images,
           r.avg_rating AS "avgRating", coalesce(r.review_count, 0)::int AS "reviewCount",
           to_char(p.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "updatedAt"
    FROM products p
    JOIN vendors v ON v.id = p.vendor_id AND v.status = 'approved'
    JOIN categories c ON c.id = p.category_id
    LEFT JOIN LATERAL (
      SELECT round(avg(rating), 2)::float8 AS avg_rating, count(*)::int AS review_count
      FROM reviews WHERE product_id = p.id
    ) r ON true
    WHERE p.id = ${id} AND p.status = 'published'`);
  return res.rows[0] ?? null;
}

export async function queryStock(id: number): Promise<{ id: number; stock: number; available: boolean } | null> {
  const res = await db.execute<{ id: number; stock: number; status: string }>(
    sql`SELECT id, stock, status FROM products WHERE id = ${id}`,
  );
  const row = res.rows[0];
  if (!row || row.status !== "published") return null;
  return { id: row.id, stock: row.stock, available: row.stock > 0 };
}

export type ReviewRow = { id: number; rating: number; body: string; createdAt: string; authorName: string; userId: number };

export async function queryReviews(productId: number, limit = 20): Promise<ReviewRow[]> {
  const res = await db.execute<ReviewRow>(sql`
    SELECT r.id, r.rating, r.body, r.user_id AS "userId", u.name AS "authorName",
           to_char(r.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS "createdAt"
    FROM reviews r JOIN users u ON u.id = r.user_id
    WHERE r.product_id = ${productId}
    ORDER BY r.created_at DESC
    LIMIT ${limit}`);
  return res.rows;
}

/* ------------------------------- home, vendors, categories ------------------------------- */

export type CategoryCard = { id: number; name: string; slug: string; path: string; productCount: number };

export async function queryTopCategories(): Promise<CategoryCard[]> {
  const res = await db.execute<CategoryCard>(sql`
    SELECT c.id, c.name, c.slug, c.path, count(p.id)::int AS "productCount"
    FROM categories c
    LEFT JOIN categories d ON d.path = c.path OR d.path LIKE c.path || '/%'
    LEFT JOIN products p ON p.category_id = d.id AND p.status = 'published'
    WHERE c.parent_id IS NULL
    GROUP BY c.id
    ORDER BY c.name`);
  return res.rows;
}

export type VendorCard = { id: number; slug: string; name: string; description: string; imageUrl: string; productCount: number };

export async function queryVendors(limit = 60): Promise<VendorCard[]> {
  const res = await db.execute<VendorCard>(sql`
    SELECT v.id, v.slug, v.name, v.description, v.image_url AS "imageUrl",
           (SELECT count(*)::int FROM products p WHERE p.vendor_id = v.id AND p.status = 'published') AS "productCount"
    FROM vendors v
    WHERE v.status = 'approved'
    ORDER BY v.name
    LIMIT ${limit}`);
  return res.rows;
}

export async function queryVendorBySlug(slug: string): Promise<VendorCard | null> {
  const res = await db.execute<VendorCard>(sql`
    SELECT v.id, v.slug, v.name, v.description, v.image_url AS "imageUrl",
           (SELECT count(*)::int FROM products p WHERE p.vendor_id = v.id AND p.status = 'published') AS "productCount"
    FROM vendors v WHERE v.slug = ${slug} AND v.status = 'approved'`);
  return res.rows[0] ?? null;
}

export type CategoryNode = { id: number; name: string; slug: string; path: string };

export type CategoryPage = {
  category: CategoryNode;
  breadcrumbs: CategoryNode[];
  children: (CategoryNode & { productCount: number })[];
};

export async function queryCategoryPage(path: string): Promise<CategoryPage | null> {
  const parts = path.split("/");
  const prefixes = parts.map((_, i) => parts.slice(0, i + 1).join("/"));
  const crumbs = await db.execute<CategoryNode>(sql`
    SELECT id, name, slug, path FROM categories WHERE path IN (${sql.join(
      prefixes.map((p) => sql`${p}`),
      sql`, `,
    )}) ORDER BY length(path)`);
  const breadcrumbs = crumbs.rows;
  const category = breadcrumbs.find((c) => c.path === path);
  if (!category || breadcrumbs.length !== prefixes.length) return null;
  const kids = await db.execute<CategoryNode & { productCount: number }>(sql`
    SELECT c.id, c.name, c.slug, c.path,
           (SELECT count(*)::int FROM products p
              JOIN categories d ON d.id = p.category_id
             WHERE p.status = 'published' AND (d.path = c.path OR d.path LIKE c.path || '/%')) AS "productCount"
    FROM categories c WHERE c.parent_id = ${category.id} ORDER BY c.name`);
  return { category, breadcrumbs, children: kids.rows };
}

export async function queryAllCategories(): Promise<(CategoryNode & { depth: number })[]> {
  const res = await db.execute<CategoryNode & { depth: number }>(sql`
    SELECT id, name, slug, path, (length(path) - length(replace(path, '/', '')))::int AS depth
    FROM categories ORDER BY path`);
  return res.rows;
}

/* --------------------------- static-params / sitemap helpers --------------------------- */

export async function queryTopCategoryPaths(): Promise<string[]> {
  const res = await db.execute<{ path: string }>(sql`SELECT path FROM categories WHERE parent_id IS NULL ORDER BY path`);
  return res.rows.map((r) => r.path);
}

export async function queryPopularProductIds(limit: number): Promise<number[]> {
  const res = await db.execute<{ id: number }>(sql`
    SELECT p.id
    FROM products p JOIN vendors v ON v.id = p.vendor_id AND v.status = 'approved'
    WHERE p.status = 'published'
    ORDER BY (SELECT count(*) FROM reviews r WHERE r.product_id = p.id) DESC, p.id
    LIMIT ${limit}`);
  return res.rows.map((r) => r.id);
}

export async function queryVendorSlugs(limit: number): Promise<string[]> {
  const res = await db.execute<{ slug: string }>(
    sql`SELECT slug FROM vendors WHERE status = 'approved' ORDER BY id LIMIT ${limit}`,
  );
  return res.rows.map((r) => r.slug);
}

export async function querySitemapData() {
  const [products, vendors, categories] = await Promise.all([
    db.execute<{ id: number; updatedAt: string }>(sql`
      SELECT p.id, to_char(p.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "updatedAt"
      FROM products p JOIN vendors v ON v.id = p.vendor_id AND v.status = 'approved'
      WHERE p.status = 'published' ORDER BY p.id LIMIT 10000`),
    db.execute<{ slug: string }>(sql`SELECT slug FROM vendors WHERE status = 'approved' ORDER BY id`),
    db.execute<{ path: string }>(sql`SELECT path FROM categories ORDER BY path`),
  ]);
  return { products: products.rows, vendors: vendors.rows.map((r) => r.slug), categories: categories.rows.map((r) => r.path) };
}
