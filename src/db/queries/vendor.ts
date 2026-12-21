import { sql } from "drizzle-orm";
import { db } from "@/db";
import type { OrderStatus } from "@/db/schema";

export type VendorStats = {
  products: number;
  published: number;
  openOrders: number;
  completedOrders: number;
  revenueCents: number;
  lowStock: number;
};

export async function queryVendorStats(vendorId: number): Promise<VendorStats> {
  const res = await db.execute<VendorStats>(sql`
    SELECT
      (SELECT count(*)::int FROM products WHERE vendor_id = ${vendorId}) AS products,
      (SELECT count(*)::int FROM products WHERE vendor_id = ${vendorId} AND status = 'published') AS published,
      (SELECT count(*)::int FROM products WHERE vendor_id = ${vendorId} AND stock <= 3 AND status = 'published') AS "lowStock",
      (SELECT count(DISTINCT o.id)::int FROM orders o JOIN order_items oi ON oi.order_id = o.id
         JOIN products p ON p.id = oi.product_id WHERE p.vendor_id = ${vendorId} AND o.status IN ('reserved','confirmed')) AS "openOrders",
      (SELECT count(DISTINCT o.id)::int FROM orders o JOIN order_items oi ON oi.order_id = o.id
         JOIN products p ON p.id = oi.product_id WHERE p.vendor_id = ${vendorId} AND o.status = 'completed') AS "completedOrders",
      (SELECT coalesce(sum(oi.quantity * oi.unit_price_cents), 0)::bigint::float8 FROM orders o JOIN order_items oi ON oi.order_id = o.id
         JOIN products p ON p.id = oi.product_id WHERE p.vendor_id = ${vendorId} AND o.status = 'completed') AS "revenueCents"`);
  return res.rows[0];
}

export type TopProduct = { id: number; title: string; units: number; revenueCents: number };

export async function queryVendorTopProducts(vendorId: number, limit = 5): Promise<TopProduct[]> {
  const res = await db.execute<TopProduct>(sql`
    SELECT p.id, p.title, sum(oi.quantity)::int AS units, sum(oi.quantity * oi.unit_price_cents)::bigint::float8 AS "revenueCents"
    FROM products p
    JOIN order_items oi ON oi.product_id = p.id
    JOIN orders o ON o.id = oi.order_id AND o.status = 'completed'
    WHERE p.vendor_id = ${vendorId}
    GROUP BY p.id ORDER BY units DESC, p.id LIMIT ${limit}`);
  return res.rows;
}

export type VendorProductRow = {
  id: number;
  title: string;
  priceCents: number;
  stock: number;
  status: "draft" | "published";
  categoryName: string;
};

export async function queryVendorProducts(vendorId: number, limit = 200): Promise<VendorProductRow[]> {
  const res = await db.execute<VendorProductRow>(sql`
    SELECT p.id, p.title, p.price_cents AS "priceCents", p.stock, p.status, c.name AS "categoryName"
    FROM products p JOIN categories c ON c.id = p.category_id
    WHERE p.vendor_id = ${vendorId}
    ORDER BY p.updated_at DESC, p.id DESC LIMIT ${limit}`);
  return res.rows;
}

export type VendorProductEdit = {
  id: number;
  title: string;
  description: string;
  condition: string;
  priceCents: number;
  stock: number;
  categoryId: number;
  status: "draft" | "published";
  images: { id: number; url: string }[];
};

/** Ownership check built into the query: only the owning vendor can load a product for editing. */
export async function queryVendorProductForEdit(productId: number, vendorId: number): Promise<VendorProductEdit | null> {
  const res = await db.execute<VendorProductEdit>(sql`
    SELECT p.id, p.title, p.description, p.condition, p.price_cents AS "priceCents", p.stock,
           p.category_id AS "categoryId", p.status,
           (SELECT coalesce(json_agg(json_build_object('id', i.id, 'url', i.url) ORDER BY i.position, i.id), '[]'::json)
              FROM product_images i WHERE i.product_id = p.id) AS images
    FROM products p WHERE p.id = ${productId} AND p.vendor_id = ${vendorId}`);
  return res.rows[0] ?? null;
}

export type VendorOrderRow = {
  id: number;
  status: OrderStatus;
  createdAt: string;
  buyerName: string;
  totalCents: number;
  items: { title: string; quantity: number; unitPriceCents: number }[];
};

export async function queryVendorOrders(vendorId: number, limit = 100): Promise<VendorOrderRow[]> {
  const res = await db.execute<VendorOrderRow>(sql`
    SELECT o.id, o.status, u.name AS "buyerName",
           to_char(o.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') AS "createdAt",
           sum(oi.quantity * oi.unit_price_cents)::float8 AS "totalCents",
           json_agg(json_build_object('title', p.title, 'quantity', oi.quantity, 'unitPriceCents', oi.unit_price_cents) ORDER BY oi.id) AS items
    FROM orders o
    JOIN users u ON u.id = o.buyer_id
    JOIN order_items oi ON oi.order_id = o.id
    JOIN products p ON p.id = oi.product_id AND p.vendor_id = ${vendorId}
    GROUP BY o.id, u.name
    ORDER BY o.created_at DESC, o.id DESC
    LIMIT ${limit}`);
  return res.rows;
}
