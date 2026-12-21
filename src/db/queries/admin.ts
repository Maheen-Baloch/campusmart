import { sql } from "drizzle-orm";
import { db } from "@/db";

export type AdminStats = {
  users: number;
  buyers: number;
  vendorsApproved: number;
  vendorsPending: number;
  vendorsSuspended: number;
  products: number;
  published: number;
  orders: number;
  gmvCents: number;
  reviews: number;
};

export async function queryAdminStats(): Promise<AdminStats> {
  const res = await db.execute<AdminStats>(sql`
    SELECT
      (SELECT count(*)::int FROM users) AS users,
      (SELECT count(*)::int FROM users WHERE role = 'buyer') AS buyers,
      (SELECT count(*)::int FROM vendors WHERE status = 'approved') AS "vendorsApproved",
      (SELECT count(*)::int FROM vendors WHERE status = 'pending') AS "vendorsPending",
      (SELECT count(*)::int FROM vendors WHERE status = 'suspended') AS "vendorsSuspended",
      (SELECT count(*)::int FROM products) AS products,
      (SELECT count(*)::int FROM products WHERE status = 'published') AS published,
      (SELECT count(*)::int FROM orders) AS orders,
      (SELECT coalesce(sum(total_cents), 0)::bigint::float8 FROM orders WHERE status = 'completed') AS "gmvCents",
      (SELECT count(*)::int FROM reviews) AS reviews`);
  return res.rows[0];
}

export type AdminVendorRow = {
  id: number;
  slug: string;
  name: string;
  ownerName: string;
  ownerEmail: string;
  status: "pending" | "approved" | "suspended";
  productCount: number;
};

export async function queryAdminVendors(status?: string, limit = 100): Promise<AdminVendorRow[]> {
  const where = status && ["pending", "approved", "suspended"].includes(status) ? sql`WHERE v.status = ${status}::vendor_status` : sql``;
  const res = await db.execute<AdminVendorRow>(sql`
    SELECT v.id, v.slug, v.name, u.name AS "ownerName", u.email AS "ownerEmail", v.status,
           (SELECT count(*)::int FROM products p WHERE p.vendor_id = v.id) AS "productCount"
    FROM vendors v JOIN users u ON u.id = v.owner_id
    ${where}
    ORDER BY (v.status = 'pending') DESC, v.name
    LIMIT ${limit}`);
  return res.rows;
}

export type AdminProductRow = { id: number; title: string; vendorName: string; priceCents: number; status: string; stock: number };

export async function queryAdminProducts(q: string, limit = 50): Promise<AdminProductRow[]> {
  const like = "%" + q.replace(/[\\%_]/g, (c) => `\\${c}`) + "%";
  const res = await db.execute<AdminProductRow>(sql`
    SELECT p.id, p.title, v.name AS "vendorName", p.price_cents AS "priceCents", p.status, p.stock
    FROM products p JOIN vendors v ON v.id = p.vendor_id
    ${q ? sql`WHERE p.title ILIKE ${like}` : sql``}
    ORDER BY p.id DESC LIMIT ${limit}`);
  return res.rows;
}

export type AdminUserRow = { id: number; name: string; email: string; role: string; createdAt: string };

export async function queryAdminUsers(limit = 100): Promise<AdminUserRow[]> {
  const res = await db.execute<AdminUserRow>(sql`
    SELECT id, name, email, role, to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS "createdAt"
    FROM users ORDER BY id DESC LIMIT ${limit}`);
  return res.rows;
}

export type AdminOrderRow = { id: number; buyerName: string; status: string; totalCents: number; createdAt: string };

export async function queryAdminOrders(limit = 100): Promise<AdminOrderRow[]> {
  const res = await db.execute<AdminOrderRow>(sql`
    SELECT o.id, u.name AS "buyerName", o.status, o.total_cents AS "totalCents",
           to_char(o.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') AS "createdAt"
    FROM orders o JOIN users u ON u.id = o.buyer_id
    ORDER BY o.created_at DESC, o.id DESC LIMIT ${limit}`);
  return res.rows;
}

export async function queryOrdersByStatus(): Promise<{ status: string; count: number }[]> {
  const res = await db.execute<{ status: string; count: number }>(
    sql`SELECT status::text AS status, count(*)::int AS count FROM orders GROUP BY status ORDER BY count DESC`,
  );
  return res.rows;
}

export async function queryTopVendors(limit = 8): Promise<{ name: string; slug: string; revenueCents: number; orders: number }[]> {
  const res = await db.execute<{ name: string; slug: string; revenueCents: number; orders: number }>(sql`
    SELECT v.name, v.slug, sum(oi.quantity * oi.unit_price_cents)::bigint::float8 AS "revenueCents", count(DISTINCT o.id)::int AS orders
    FROM vendors v
    JOIN products p ON p.vendor_id = v.id
    JOIN order_items oi ON oi.product_id = p.id
    JOIN orders o ON o.id = oi.order_id AND o.status = 'completed'
    GROUP BY v.id ORDER BY "revenueCents" DESC LIMIT ${limit}`);
  return res.rows;
}

export type AdminReviewRow = { id: number; productId: number; productTitle: string; authorName: string; rating: number; body: string };

export async function queryRecentReviews(limit = 20): Promise<AdminReviewRow[]> {
  const res = await db.execute<AdminReviewRow>(sql`
    SELECT r.id, r.product_id AS "productId", p.title AS "productTitle", u.name AS "authorName", r.rating, r.body
    FROM reviews r JOIN products p ON p.id = r.product_id JOIN users u ON u.id = r.user_id
    ORDER BY r.created_at DESC LIMIT ${limit}`);
  return res.rows;
}
