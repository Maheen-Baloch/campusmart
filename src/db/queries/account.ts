import { sql } from "drizzle-orm";
import { db } from "@/db";
import type { OrderStatus } from "@/db/schema";

export type OrderItemRow = { productId: number; title: string; quantity: number; unitPriceCents: number };
export type OrderRow = {
  id: number;
  status: OrderStatus;
  totalCents: number;
  createdAt: string;
  items: OrderItemRow[];
};

const ITEMS_AGG = sql`
  coalesce(json_agg(json_build_object(
    'productId', oi.product_id, 'title', p.title, 'quantity', oi.quantity, 'unitPriceCents', oi.unit_price_cents
  ) ORDER BY oi.id) FILTER (WHERE oi.id IS NOT NULL), '[]'::json) AS items`;

/** Buyer's orders, items included, in ONE query (no per-order follow-up queries). */
export async function queryBuyerOrders(buyerId: number, limit = 50): Promise<OrderRow[]> {
  const res = await db.execute<OrderRow>(sql`
    SELECT o.id, o.status, o.total_cents AS "totalCents",
           to_char(o.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') AS "createdAt",
           ${ITEMS_AGG}
    FROM orders o
    LEFT JOIN order_items oi ON oi.order_id = o.id
    LEFT JOIN products p ON p.id = oi.product_id
    WHERE o.buyer_id = ${buyerId}
    GROUP BY o.id
    ORDER BY o.created_at DESC, o.id DESC
    LIMIT ${limit}`);
  return res.rows;
}

/**
 * Ownership is enforced IN THE QUERY (buyer_id = $2). Someone else's order id simply returns
 * no row, which the page turns into notFound() -> 404, never leaking that the order exists.
 */
export async function queryBuyerOrder(orderId: number, buyerId: number): Promise<OrderRow | null> {
  const res = await db.execute<OrderRow>(sql`
    SELECT o.id, o.status, o.total_cents AS "totalCents",
           to_char(o.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') AS "createdAt",
           ${ITEMS_AGG}
    FROM orders o
    LEFT JOIN order_items oi ON oi.order_id = o.id
    LEFT JOIN products p ON p.id = oi.product_id
    WHERE o.id = ${orderId} AND o.buyer_id = ${buyerId}
    GROUP BY o.id`);
  return res.rows[0] ?? null;
}

export type WishlistRow = { productId: number; title: string; priceCents: number; image: string | null; vendorName: string };

export async function queryWishlist(userId: number): Promise<WishlistRow[]> {
  const res = await db.execute<WishlistRow>(sql`
    SELECT p.id AS "productId", p.title, p.price_cents AS "priceCents", v.name AS "vendorName",
           (SELECT url FROM product_images WHERE product_id = p.id ORDER BY position, id LIMIT 1) AS image
    FROM wishlist_items w
    JOIN products p ON p.id = w.product_id AND p.status = 'published'
    JOIN vendors v ON v.id = p.vendor_id
    WHERE w.user_id = ${userId}
    ORDER BY p.title`);
  return res.rows;
}

export async function queryIsWishlisted(userId: number, productId: number): Promise<boolean> {
  const res = await db.execute<{ one: number }>(
    sql`SELECT 1 AS one FROM wishlist_items WHERE user_id = ${userId} AND product_id = ${productId}`,
  );
  return res.rows.length > 0;
}

export async function queryBuyerStats(userId: number) {
  const res = await db.execute<{ total: number; open: number; wishlist: number }>(sql`
    SELECT
      (SELECT count(*)::int FROM orders WHERE buyer_id = ${userId}) AS total,
      (SELECT count(*)::int FROM orders WHERE buyer_id = ${userId} AND status IN ('reserved','confirmed')) AS open,
      (SELECT count(*)::int FROM wishlist_items WHERE user_id = ${userId}) AS wishlist`);
  return res.rows[0];
}

/** A buyer may review a product only after a COMPLETED order that contains it. */
export async function queryCanReview(userId: number, productId: number): Promise<{ eligible: boolean; already: boolean }> {
  const res = await db.execute<{ eligible: boolean; already: boolean }>(sql`
    SELECT
      EXISTS (SELECT 1 FROM orders o JOIN order_items oi ON oi.order_id = o.id
              WHERE o.buyer_id = ${userId} AND o.status = 'completed' AND oi.product_id = ${productId}) AS eligible,
      EXISTS (SELECT 1 FROM reviews WHERE user_id = ${userId} AND product_id = ${productId}) AS already`);
  return res.rows[0];
}
