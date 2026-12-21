import "./_env";
import { sql } from "drizzle-orm";
import { db, pool } from "../src/db/client";
import { getQueryCount, resetQueryCount } from "../src/db/instrument";
import { queryBuyerOrders } from "../src/db/queries/account";
import { queryCatalogue } from "../src/db/queries/catalogue";
import { parseCatalogueParams } from "../src/lib/validation";

/** N+1 evidence (M4.2): counts SQL statements for "naive" vs "fixed" implementations of two pages. */
async function measure<T>(label: string, fn: () => Promise<T>) {
  resetQueryCount();
  const s = performance.now();
  await fn();
  const ms = performance.now() - s;
  console.log(`${label.padEnd(52)} ${String(getQueryCount()).padStart(4)} queries   ${ms.toFixed(1).padStart(7)} ms`);
}

async function main() {
  const N = 24;
  console.log(`\nCatalogue page (${N} product cards)\n`);
  await measure("NAIVE: 1 list query + per-product vendor/image/rating", async () => {
    const list = (await db.execute<{ id: number; vendor_id: number; category_id: number }>(
      sql`SELECT id, vendor_id, category_id FROM products WHERE status='published' ORDER BY created_at DESC, id DESC LIMIT ${N}`)).rows;
    for (const p of list) {
      await db.execute(sql`SELECT name, slug FROM vendors WHERE id = ${p.vendor_id}`);
      await db.execute(sql`SELECT name FROM categories WHERE id = ${p.category_id}`);
      await db.execute(sql`SELECT url FROM product_images WHERE product_id = ${p.id} ORDER BY position LIMIT 1`);
      await db.execute(sql`SELECT avg(rating), count(*) FROM reviews WHERE product_id = ${p.id}`);
    }
  });
  await measure("FIXED: queryCatalogue() - JOIN + LATERAL, + count", () => queryCatalogue(parseCatalogueParams({ limit: String(N) })));

  const buyer = (await db.execute<{ buyer_id: number }>(sql`SELECT buyer_id FROM orders GROUP BY buyer_id ORDER BY count(*) DESC LIMIT 1`)).rows[0].buyer_id;
  const mine = (await db.execute<{ n: number }>(sql`SELECT count(*)::int n FROM orders WHERE buyer_id=${buyer}`)).rows[0].n;
  console.log(`\nBuyer order history (${mine} orders for the busiest buyer)\n`);
  await measure("NAIVE: 1 query for orders + 1 per order for its items", async () => {
    const orders = (await db.execute<{ id: number }>(sql`SELECT id FROM orders WHERE buyer_id=${buyer} ORDER BY created_at DESC LIMIT 50`)).rows;
    for (const o of orders) await db.execute(sql`SELECT oi.*, p.title FROM order_items oi JOIN products p ON p.id=oi.product_id WHERE oi.order_id=${o.id}`);
  });
  await measure("FIXED: queryBuyerOrders() - one JOIN + json_agg", () => queryBuyerOrders(buyer));
  await pool.end();
}
main();
