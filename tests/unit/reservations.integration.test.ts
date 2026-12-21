import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db, pool } from "@/db/client";
import { changeOrderStatus, reserveProduct } from "@/db/orders";

/**
 * Integration tests against the real PostgreSQL database (needs `npm run db:setup` first).
 * They create their own rows and delete them afterwards.
 */
let reachable = false;
try {
  await pool.query("SELECT 1");
  reachable = true;
} catch {
  console.warn("Database not reachable: skipping integration tests");
}

const stamp = Date.now();
let vendorId = 0, vendorOwnerId = 0, categoryId = 0;
const buyerIds: number[] = [];
const productIds: number[] = [];

async function makeProduct(stock: number, price = 100000): Promise<number> {
  const r = await db.execute<{ id: number }>(sql`
    INSERT INTO products (vendor_id, category_id, title, price_cents, stock, status)
    VALUES (${vendorId}, ${categoryId}, ${"itest-" + stamp}, ${price}, ${stock}, 'published') RETURNING id`);
  productIds.push(r.rows[0].id);
  return r.rows[0].id;
}
const stockOf = async (id: number) => (await db.execute<{ stock: number }>(sql`SELECT stock FROM products WHERE id=${id}`)).rows[0].stock;

describe.skipIf(!reachable)("reservations (PostgreSQL)", () => {
  beforeAll(async () => {
    categoryId = (await db.execute<{ id: number }>(sql`SELECT id FROM categories LIMIT 1`)).rows[0].id;
    const u = await db.execute<{ id: number }>(sql`INSERT INTO users (email, password_hash, name, role) VALUES (${`itest-v-${stamp}@x.test`}, 'x', 'IT Vendor', 'vendor') RETURNING id`);
    vendorOwnerId = u.rows[0].id;
    vendorId = (await db.execute<{ id: number }>(sql`INSERT INTO vendors (owner_id, slug, name, status) VALUES (${vendorOwnerId}, ${`itest-${stamp}`}, 'IT Store', 'approved') RETURNING id`)).rows[0].id;
    for (let i = 0; i < 40; i++) {
      const b = await db.execute<{ id: number }>(sql`INSERT INTO users (email, password_hash, name, role) VALUES (${`itest-b${i}-${stamp}@x.test`}, 'x', ${"IT Buyer " + i}, 'buyer') RETURNING id`);
      buyerIds.push(b.rows[0].id);
    }
  });

  afterAll(async () => {
    await db.execute(sql`DELETE FROM orders WHERE buyer_id = ANY(${sql.raw(`ARRAY[${buyerIds.join(",") || 0}]`)})`);
    await db.execute(sql`DELETE FROM products WHERE vendor_id = ${vendorId}`);
    await db.execute(sql`DELETE FROM users WHERE email LIKE ${`itest-%-${stamp}@x.test`}`);
    await pool.end();
  });

  it("40 buyers race for the LAST unit: exactly one succeeds, stock ends at 0", async () => {
    const id = await makeProduct(1);
    const results = await Promise.all(buyerIds.map((buyerId) => reserveProduct(db, { buyerId, productId: id, quantity: 1 })));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok && r.code === "out_of_stock")).toHaveLength(39);
    expect(await stockOf(id)).toBe(0);
    const orders = await db.execute<{ n: number }>(sql`SELECT count(*)::int n FROM order_items WHERE product_id=${id}`);
    expect(orders.rows[0].n).toBe(1); // no phantom orders for the losers
  });

  it("40 buyers, stock 7: exactly 7 succeed (never oversells)", async () => {
    const id = await makeProduct(7);
    const results = await Promise.all(buyerIds.map((buyerId) => reserveProduct(db, { buyerId, productId: id, quantity: 1 })));
    expect(results.filter((r) => r.ok)).toHaveLength(7);
    expect(await stockOf(id)).toBe(0);
  });

  it("mixed quantities never push stock below zero", async () => {
    const id = await makeProduct(10);
    const results = await Promise.all(buyerIds.slice(0, 20).map((buyerId, i) => reserveProduct(db, { buyerId, productId: id, quantity: (i % 3) + 1 })));
    const sold = (await db.execute<{ n: number }>(sql`SELECT coalesce(sum(quantity),0)::int n FROM order_items WHERE product_id=${id}`)).rows[0].n;
    expect(await stockOf(id)).toBe(10 - sold);
    expect(await stockOf(id)).toBeGreaterThanOrEqual(0);
    expect(results.some((r) => r.ok)).toBe(true);
  });

  it("explains insufficient stock and records the unit price", async () => {
    const id = await makeProduct(2, 55500);
    const tooMany = await reserveProduct(db, { buyerId: buyerIds[0], productId: id, quantity: 3 });
    expect(tooMany).toMatchObject({ ok: false, code: "insufficient_stock" });
    expect(await stockOf(id)).toBe(2);
    const ok = await reserveProduct(db, { buyerId: buyerIds[0], productId: id, quantity: 2 });
    expect(ok).toMatchObject({ ok: true, totalCents: 111000 });
  });

  it("refuses draft products and unapproved vendors", async () => {
    const id = await makeProduct(5);
    await db.execute(sql`UPDATE products SET status='draft' WHERE id=${id}`);
    expect(await reserveProduct(db, { buyerId: buyerIds[1], productId: id, quantity: 1 })).toMatchObject({ ok: false, code: "not_found" });
    await db.execute(sql`UPDATE products SET status='published' WHERE id=${id}`);
    await db.execute(sql`UPDATE vendors SET status='suspended' WHERE id=${vendorId}`);
    expect(await reserveProduct(db, { buyerId: buyerIds[1], productId: id, quantity: 1 })).toMatchObject({ ok: false });
    await db.execute(sql`UPDATE vendors SET status='approved' WHERE id=${vendorId}`);
    expect(await stockOf(id)).toBe(5);
  });

  it("cancelling restocks; only the right actor can change an order", async () => {
    const id = await makeProduct(3);
    const res = await reserveProduct(db, { buyerId: buyerIds[2], productId: id, quantity: 2 });
    if (!res.ok) throw new Error("setup failed");
    expect(await stockOf(id)).toBe(1);
    // another buyer cannot cancel it
    expect(await changeOrderStatus(db, { orderId: res.orderId, to: "cancelled", actor: "buyer", buyerId: buyerIds[3] })).toMatchObject({ ok: false, code: "not_found" });
    // a different vendor cannot touch it
    expect(await changeOrderStatus(db, { orderId: res.orderId, to: "confirmed", actor: "vendor", vendorId: vendorId + 99999 })).toMatchObject({ ok: false, code: "not_found" });
    // the owner can cancel -> restock
    expect(await changeOrderStatus(db, { orderId: res.orderId, to: "cancelled", actor: "buyer", buyerId: buyerIds[2] })).toMatchObject({ ok: true });
    expect(await stockOf(id)).toBe(3);
    // cancelling twice is rejected and does not restock twice
    expect(await changeOrderStatus(db, { orderId: res.orderId, to: "cancelled", actor: "buyer", buyerId: buyerIds[2] })).toMatchObject({ ok: false, code: "invalid_transition" });
    expect(await stockOf(id)).toBe(3);
  });
});
