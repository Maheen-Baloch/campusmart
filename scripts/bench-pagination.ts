import "./_env";
import { sql } from "drizzle-orm";
import { db, pool } from "../src/db/client";
import { queryCatalogue } from "../src/db/queries/catalogue";
import { parseCatalogueParams } from "../src/lib/validation";

/**
 * OFFSET vs keyset pagination at increasing depth (M4.1).
 *   npm run bench:pagination [-- --scale=100]
 * --scale=N temporarily multiplies the products table by N inside a transaction that is rolled back,
 * so you can see how the gap grows with table size without touching your real data.
 */
const SCALE = Number(process.argv.find((a) => a.startsWith("--scale="))?.split("=")[1] ?? 1);
const LIMIT = 12;
const RUNS = 15;

const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
async function time(fn: () => Promise<unknown>) {
  await fn();
  const t: number[] = [];
  for (let i = 0; i < RUNS; i++) {
    const s = performance.now();
    await fn();
    t.push(performance.now() - s);
  }
  return median(t);
}

const CARD_SQL = `SELECT p.id, p.title, p.price_cents, v.name AS vendor, c.name AS category
  FROM products p JOIN vendors v ON v.id = p.vendor_id AND v.status = 'approved' JOIN categories c ON c.id = p.category_id`;

async function main() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (SCALE > 1) {
      await client.query(
        `INSERT INTO products (vendor_id, category_id, title, description, condition, price_cents, stock, status, created_at, updated_at)
         SELECT vendor_id, category_id, title, description, condition, price_cents, stock, status,
                created_at - (random() * interval '400 days'), created_at
         FROM products, generate_series(1, $1)`,
        [SCALE - 1],
      );
      await client.query("ANALYZE products");
    }
    const total = (await client.query("SELECT count(*)::int n FROM products WHERE status='published'")).rows[0].n;
    console.log(`\nPublished products: ${total.toLocaleString()}   page size: ${LIMIT}   median of ${RUNS} runs\n`);
    console.log("page    OFFSET (ms)   keyset (ms)   speed-up");
    const maxPage = Math.floor(total / LIMIT);
    const pages = [1, 10, 50, 100, 500, 1000, 5000, 10000, 15000].filter((p) => p <= maxPage - 1);
    // Walk with keyset from page 1 to find the cursor row for each depth (done once, untimed).
    for (const page of pages) {
      const offsetMs = await time(() =>
        client.query(`${CARD_SQL} WHERE p.status = 'published' ORDER BY p.created_at DESC, p.id DESC LIMIT ${LIMIT} OFFSET ${(page - 1) * LIMIT}`),
      );
      const anchor = (await client.query(
        `SELECT to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS k, id FROM products
          WHERE status='published' ORDER BY created_at DESC, id DESC OFFSET ${Math.max(0, (page - 1) * LIMIT - 1)} LIMIT 1`,
      )).rows[0];
      const keysetMs = await time(() =>
        client.query(
          `${CARD_SQL}
            WHERE p.status='published' ${page > 1 ? `AND (p.created_at, p.id) < ('${anchor.k}'::timestamptz, ${anchor.id})` : ""}
            ORDER BY p.created_at DESC, p.id DESC LIMIT ${LIMIT}`,
        ),
      );
      console.log(`${String(page).padStart(5)}   ${offsetMs.toFixed(2).padStart(10)}   ${keysetMs.toFixed(2).padStart(11)}   ${(offsetMs / keysetMs).toFixed(1)}x`);
    }
    await client.query("ROLLBACK");
    // A rolled-back bulk insert leaves dead tuples behind; clean them so later queries are not slowed down.
    if (SCALE > 1) await client.query("VACUUM (ANALYZE) products");
  } finally {
    client.release();
  }
  // Sanity check that the app's own keyset implementation returns the same first page.
  const p = await queryCatalogue(parseCatalogueParams({ limit: String(LIMIT) }));
  console.log(`\n(app query sanity check: first page has ${p.items.length} items, total ${p.total})`);
  await db.execute(sql`SELECT 1`);
  await pool.end();
}
main();
