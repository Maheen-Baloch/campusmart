import "./_env";
import { sql } from "drizzle-orm";
import { db, pool } from "../src/db/client";
import { reserveProduct } from "../src/db/orders";

/**
 * Concurrency demo for M3.4: N buyers try to reserve the same limited stock at the same moment.
 *   npm run test:concurrency [-- --buyers=50 --stock=1]
 * Expected: successes === stock, final stock === 0, never negative, no orders for the losers.
 */
const arg = (name: string, d: number) => Number(process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? d);
const BUYERS = arg("buyers", 50), STOCK = arg("stock", 1);

async function main() {
  const stamp = Date.now();
  const cat = (await db.execute<{ id: number }>(sql`SELECT id FROM categories LIMIT 1`)).rows[0].id;
  const owner = (await db.execute<{ id: number }>(sql`INSERT INTO users (email,password_hash,name,role) VALUES (${`conc-v-${stamp}@x.test`},'x','Conc Vendor','vendor') RETURNING id`)).rows[0].id;
  const vendor = (await db.execute<{ id: number }>(sql`INSERT INTO vendors (owner_id,slug,name,status) VALUES (${owner},${`conc-${stamp}`},'Conc Store','approved') RETURNING id`)).rows[0].id;
  const product = (await db.execute<{ id: number }>(sql`INSERT INTO products (vendor_id,category_id,title,price_cents,stock,status) VALUES (${vendor},${cat},'Concurrency test item',100000,${STOCK},'published') RETURNING id`)).rows[0].id;
  const buyers: number[] = [];
  for (let i = 0; i < BUYERS; i++) buyers.push((await db.execute<{ id: number }>(sql`INSERT INTO users (email,password_hash,name,role) VALUES (${`conc-b${i}-${stamp}@x.test`},'x',${`Buyer ${i}`},'buyer') RETURNING id`)).rows[0].id);

  console.log(`${BUYERS} buyers race for ${STOCK} unit(s) of product #${product} …`);
  const started = performance.now();
  const results = await Promise.all(buyers.map((buyerId) => reserveProduct(db, { buyerId, productId: product, quantity: 1 })));
  const ms = Math.round(performance.now() - started);

  const ok = results.filter((r) => r.ok).length;
  const reasons = results.filter((r) => !r.ok).reduce<Record<string, number>>((a, r) => ((a[(r as { code: string }).code] = (a[(r as { code: string }).code] ?? 0) + 1), a), {});
  const stock = (await db.execute<{ stock: number }>(sql`SELECT stock FROM products WHERE id=${product}`)).rows[0].stock;
  const orders = (await db.execute<{ n: number }>(sql`SELECT count(*)::int n FROM order_items WHERE product_id=${product}`)).rows[0].n;
  console.log({ successes: ok, rejected: reasons, finalStock: stock, ordersCreated: orders, ms });
  const pass = ok === Math.min(STOCK, BUYERS) && stock === Math.max(0, STOCK - BUYERS) && orders === ok;
  console.log(pass ? "✔ PASS: no overselling, no negative stock, no phantom orders" : "✘ FAIL");

  await db.execute(sql`DELETE FROM orders WHERE buyer_id = ANY(${sql.raw(`ARRAY[${buyers.join(",")}]`)})`);
  await db.execute(sql`DELETE FROM products WHERE id=${product}`);
  await db.execute(sql`DELETE FROM vendors WHERE id=${vendor}`);
  await db.execute(sql`DELETE FROM users WHERE email LIKE ${`conc-%-${stamp}@x.test`}`);
  await pool.end();
  process.exit(pass ? 0 : 1);
}
main();
