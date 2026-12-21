import { sql } from "drizzle-orm";
import type { DB } from "@/db";
import type { OrderStatus } from "@/db/schema";

/* ------------------------------------------------------------------------------------------
 * Reservations (M3.4) - concurrency-safe stock decrement.
 *
 * The whole thing is ONE transaction whose first statement is a conditional UPDATE:
 *     UPDATE products SET stock = stock - $q WHERE id = $id AND stock >= $q ... RETURNING ...
 * Postgres takes a row lock for the UPDATE. When two buyers race for the last unit, the second
 * UPDATE waits for the first to commit, re-evaluates `stock >= $q` against the NEW value, finds
 * it false, and affects 0 rows. We check that row count; no read-then-write window exists.
 * ---------------------------------------------------------------------------------------- */

export type ReserveFailure = "not_found" | "out_of_stock" | "insufficient_stock";
export type ReserveResult =
  | { ok: true; orderId: number; totalCents: number; productId: number; vendorSlug: string; categoryPath: string }
  | { ok: false; code: ReserveFailure; message: string };

export async function reserveProduct(
  db: DB,
  input: { buyerId: number; productId: number; quantity: number },
): Promise<ReserveResult> {
  const { buyerId, productId, quantity } = input;
  return db.transaction(async (tx) => {
    const updated = await tx.execute<{ priceCents: number; vendorSlug: string; categoryPath: string }>(sql`
      UPDATE products p
         SET stock = p.stock - ${quantity}, updated_at = now()
        FROM vendors v, categories c
       WHERE p.id = ${productId}
         AND v.id = p.vendor_id AND v.status = 'approved'
         AND c.id = p.category_id
         AND p.status = 'published'
         AND p.stock >= ${quantity}
      RETURNING p.price_cents AS "priceCents", v.slug AS "vendorSlug", c.path AS "categoryPath"`);

    if (updated.rowCount === 0) {
      // Work out WHY it failed so the buyer gets a clear message.
      const probe = await tx.execute<{ stock: number; status: string }>(
        sql`SELECT stock, status FROM products WHERE id = ${productId}`,
      );
      const row = probe.rows[0];
      if (!row || row.status !== "published") {
        return { ok: false, code: "not_found", message: "This product is no longer available." } as const;
      }
      if (row.stock === 0) {
        return { ok: false, code: "out_of_stock", message: "Sorry, someone just reserved the last unit. This item is now out of stock." } as const;
      }
      return {
        ok: false,
        code: "insufficient_stock",
        message: `Only ${row.stock} left in stock. Reduce the quantity and try again.`,
      } as const;
    }

    const { priceCents, vendorSlug, categoryPath } = updated.rows[0];
    const total = priceCents * quantity;
    const order = await tx.execute<{ id: number }>(sql`
      INSERT INTO orders (buyer_id, status, total_cents) VALUES (${buyerId}, 'reserved', ${total}) RETURNING id`);
    const orderId = order.rows[0].id;
    await tx.execute(sql`
      INSERT INTO order_items (order_id, product_id, quantity, unit_price_cents)
      VALUES (${orderId}, ${productId}, ${quantity}, ${priceCents})`);
    return { ok: true, orderId, totalCents: total, productId, vendorSlug, categoryPath } as const;
  });
}

/* ------------------------------------- order status ------------------------------------- */

export type Actor = "buyer" | "vendor" | "admin";

const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  reserved: ["confirmed", "cancelled"],
  confirmed: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

/** Pure rule: which status changes may this actor make? (unit tested) */
export function canTransition(from: OrderStatus, to: OrderStatus, actor: Actor): boolean {
  if (!TRANSITIONS[from].includes(to)) return false;
  if (actor === "buyer") return to === "cancelled" && from === "reserved"; // buyers may only cancel a fresh reservation
  return true; // vendor (own orders) / admin
}

export type StatusResult = { ok: true; productIds: number[] } | { ok: false; code: "not_found" | "invalid_transition"; message: string };

/**
 * Changes an order's status. Ownership is part of the WHERE clause:
 *  - buyer:  the order must belong to them
 *  - vendor: the order must contain at least one of THEIR products
 * Cancelling restocks the items in the same transaction.
 */
export async function changeOrderStatus(
  db: DB,
  input: { orderId: number; to: OrderStatus; actor: Actor; buyerId?: number; vendorId?: number },
): Promise<StatusResult> {
  const { orderId, to, actor } = input;
  return db.transaction(async (tx) => {
    const owner =
      actor === "buyer"
        ? sql`AND o.buyer_id = ${input.buyerId ?? -1}`
        : actor === "vendor"
          ? sql`AND EXISTS (SELECT 1 FROM order_items oi JOIN products p ON p.id = oi.product_id
                             WHERE oi.order_id = o.id AND p.vendor_id = ${input.vendorId ?? -1})`
          : sql``;
    // FOR UPDATE: serialises concurrent status changes on the same order.
    const found = await tx.execute<{ status: OrderStatus }>(
      sql`SELECT o.status FROM orders o WHERE o.id = ${orderId} ${owner} FOR UPDATE OF o`,
    );
    const current = found.rows[0]?.status;
    if (!current) return { ok: false, code: "not_found", message: "Order not found." } as const;
    if (!canTransition(current, to, actor)) {
      return { ok: false, code: "invalid_transition", message: `An order that is ${current} cannot be marked ${to}.` } as const;
    }
    await tx.execute(sql`UPDATE orders SET status = ${to}::order_status, updated_at = now() WHERE id = ${orderId}`);
    const items = await tx.execute<{ productId: number; quantity: number }>(
      sql`SELECT product_id AS "productId", quantity FROM order_items WHERE order_id = ${orderId}`,
    );
    if (to === "cancelled") {
      await tx.execute(sql`
        UPDATE products p SET stock = p.stock + oi.quantity, updated_at = now()
          FROM order_items oi WHERE oi.order_id = ${orderId} AND p.id = oi.product_id`);
    }
    return { ok: true, productIds: items.rows.map((i) => i.productId) } as const;
  });
}
