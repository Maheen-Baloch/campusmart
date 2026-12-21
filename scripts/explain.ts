import "./_env";
import { pool } from "../src/db/client";

/**
 * EXPLAIN ANALYZE evidence (M4.3). For each query we run it with the secondary indexes DROPPED
 * (inside a transaction that is rolled back, so nothing is changed) and then WITH them.
 */
const INDEXES = [
  "products_pub_created_idx", "products_pub_price_idx", "products_category_status_idx", "products_vendor_status_idx",
  "products_title_trgm_idx", "orders_buyer_created_idx", "order_items_order_idx", "order_items_product_idx",
  "reviews_product_created_idx", "product_images_product_idx",
];

const QUERIES: { name: string; sql: string; params?: unknown[] }[] = [
  { name: "Q1 catalogue: newest published, page 1 (12 rows)", sql: `SELECT p.id, p.title FROM products p WHERE p.status='published' ORDER BY p.created_at DESC, p.id DESC LIMIT 12` },
  { name: "Q2 catalogue search: title contains 'calculus' AND 'textbook'", sql: `SELECT p.id, p.title FROM products p WHERE p.status='published' AND p.title ILIKE '%calculus%' AND p.title ILIKE '%textbook%' ORDER BY p.created_at DESC LIMIT 12` },
  { name: "Q3 buyer order history with items", sql: `SELECT o.id, o.total_cents, p.title FROM orders o JOIN order_items oi ON oi.order_id=o.id JOIN products p ON p.id=oi.product_id WHERE o.buyer_id = (SELECT buyer_id FROM orders GROUP BY buyer_id ORDER BY count(*) DESC LIMIT 1) ORDER BY o.created_at DESC LIMIT 50` },
  { name: "Q4 vendor sales: completed units per product for one vendor", sql: `SELECT p.id, sum(oi.quantity) FROM products p JOIN order_items oi ON oi.product_id=p.id JOIN orders o ON o.id=oi.order_id AND o.status='completed' WHERE p.vendor_id=1 GROUP BY p.id ORDER BY 2 DESC LIMIT 5` },
  { name: "Q5 product page: reviews for one product", sql: `SELECT r.id, r.rating FROM reviews r WHERE r.product_id = (SELECT product_id FROM reviews GROUP BY product_id ORDER BY count(*) DESC LIMIT 1) ORDER BY r.created_at DESC LIMIT 20` },
  { name: "Q6 category filter: published products in category 5, cheapest first", sql: `SELECT p.id, p.price_cents FROM products p WHERE p.status='published' AND p.category_id = 5 ORDER BY p.price_cents, p.id LIMIT 12` },
];

async function explain(client: import("pg").PoolClient, q: { sql: string }) {
  const rows = (await client.query(`EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) ${q.sql}`)).rows.map((r) => r["QUERY PLAN"] as string);
  const exec = rows.find((r) => r.startsWith("Execution Time"))?.replace("Execution Time: ", "") ?? "?";
  const scans = [...new Set(rows.join("\n").match(/(Seq Scan|Index Only Scan|Index Scan|Bitmap Index Scan|Bitmap Heap Scan)( using| on)? \S+/g) ?? [])];
  return { exec, scans, plan: rows };
}

async function main() {
  const verbose = process.argv.includes("--plans");
  const client = await pool.connect();
  try {
    for (const q of QUERIES) {
      await client.query("BEGIN");
      for (const i of INDEXES) await client.query(`DROP INDEX IF EXISTS ${i}`);
      await client.query("ANALYZE");
      const before = await explain(client, q);
      await client.query("ROLLBACK");
      await client.query("ANALYZE");
      const after = await explain(client, q);
      console.log(`\n${q.name}`);
      console.log(`  without indexes: ${before.exec.padEnd(12)} ${before.scans.slice(0, 3).join("; ")}`);
      console.log(`  with indexes:    ${after.exec.padEnd(12)} ${after.scans.slice(0, 3).join("; ")}`);
      if (verbose) console.log("\n--- plan (with indexes)\n" + after.plan.join("\n"));
    }
  } finally {
    client.release();
    await pool.end();
  }
}
main();
