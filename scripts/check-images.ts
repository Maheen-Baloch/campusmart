import "./_env";
import { existsSync } from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { db, pool } from "../src/db/client";

/** Verifies that every picture referenced by the database exists in public/ (or uploads/). `npm run check:images` */
async function main() {
  const rows = (await db.execute<{ url: string }>(sql`
    SELECT DISTINCT url FROM product_images UNION SELECT DISTINCT image_url FROM vendors`)).rows;
  const missing = rows.map((r) => r.url).filter((u) => {
    if (u.startsWith("/files/")) return !existsSync(path.resolve(process.env.UPLOAD_DIR ?? "./uploads", u.slice(7)));
    return !existsSync(path.join("public", u));
  });
  const distinct = { products: (await db.execute<{ n: number }>(sql`SELECT count(DISTINCT url)::int n FROM product_images`)).rows[0].n, shops: (await db.execute<{ n: number }>(sql`SELECT count(DISTINCT image_url)::int n FROM vendors`)).rows[0].n };
  console.log(`${rows.length} distinct image URLs referenced (${distinct.products} product pictures, ${distinct.shops} shop pictures)`);
  console.log(missing.length ? `✘ MISSING:\n${missing.join("\n")}` : "✔ every referenced image exists");
  await pool.end();
  process.exit(missing.length ? 1 : 0);
}
main();
