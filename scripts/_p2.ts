import "./_env";
import { sql } from "drizzle-orm";
import { db, pool } from "../src/db/client";
import { signSession } from "../src/lib/session";
async function main() {
  const q = async (e: string) => (await db.execute<{ id: number }>(sql`SELECT id FROM users WHERE email=${e}`)).rows[0].id;
  const tok = await signSession({ sub: await q("buyer1@campusmart.test"), role: "buyer" });
  const mine = (await db.execute<{ id: number }>(sql`SELECT id FROM orders WHERE buyer_id=${await q("buyer1@campusmart.test")} ORDER BY id LIMIT 1`)).rows[0].id;
  const theirs = (await db.execute<{ id: number }>(sql`SELECT id FROM orders WHERE buyer_id=${await q("buyer2@campusmart.test")} ORDER BY id LIMIT 1`)).rows[0].id;
  for (const [label, id] of [["own", mine], ["other", theirs], ["junk", "abc"]] as const) {
    const r = await fetch(`http://localhost:3000/account/orders/${id}`, { headers: { cookie: `cm_session=${tok}` }, redirect: "manual" });
    const t = await r.text();
    console.log(label, r.status, /Order #(<!-- -->)?\d+/.test(t) ? "shows order" : "", t.includes("Order not found") ? "not-found UI" : "", t.includes('name="robots"') ? "robots meta" : "");
  }
  await pool.end();
}
main();
