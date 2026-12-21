import "./_env";
import { sql } from "drizzle-orm";
import { db, pool } from "../src/db/client";
import { signSession } from "../src/lib/session";

/**
 * HTTP smoke test against a RUNNING server (npm run build && npm start, then npm run smoke).
 * It mints real session cookies for seeded users, so it exercises proxy.ts, the DAL,
 * ownership checks, route handlers, redirects and rewrites end to end.
 */
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
let failed = 0;

async function get(path: string, init: RequestInit & { cookie?: string } = {}) {
  const { cookie, ...rest } = init;
  return fetch(BASE + path, { redirect: "manual", ...rest, headers: { ...(cookie ? { cookie: `cm_session=${cookie}` } : {}), ...(rest.headers ?? {}) } });
}

function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "  ✔" : "  ✘"} ${name}${ok ? "" : `   <-- ${detail}`}`);
  if (!ok) failed++;
}

async function main() {
  const one = async (q: ReturnType<typeof sql>) => (await db.execute<Record<string, number>>(q)).rows[0];
  const buyer = await one(sql`SELECT id FROM users WHERE email='buyer1@campusmart.test'`);
  const other = await one(sql`SELECT id FROM users WHERE email='buyer2@campusmart.test'`);
  const vendorU = await one(sql`SELECT id FROM users WHERE email='vendor1@campusmart.test'`);
  const admin = await one(sql`SELECT id FROM users WHERE email='admin@campusmart.test'`);
  const buyerTok = await signSession({ sub: buyer.id, role: "buyer" });
  const vendorTok = await signSession({ sub: vendorU.id, role: "vendor" });
  const adminTok = await signSession({ sub: admin.id, role: "admin" });
  const myOrder = await one(sql`SELECT id FROM orders WHERE buyer_id=${buyer.id} ORDER BY id LIMIT 1`);
  const theirOrder = await one(sql`SELECT id FROM orders WHERE buyer_id=${other.id} ORDER BY id LIMIT 1`);
  const product = await one(sql`SELECT p.id FROM products p JOIN vendors v ON v.id=p.vendor_id WHERE p.status='published' AND v.status='approved' ORDER BY p.id LIMIT 1`);
  const ownedByV1 = await one(sql`SELECT p.id FROM products p JOIN vendors v ON v.id=p.vendor_id WHERE v.owner_id=${vendorU.id} LIMIT 1`);
  const notOwnedByV1 = await one(sql`SELECT p.id FROM products p JOIN vendors v ON v.id=p.vendor_id WHERE v.owner_id<>${vendorU.id} LIMIT 1`);

  console.log(`\nSmoke test against ${BASE}\n\nPublic pages`);
  let r = await get("/"); let t = await r.text();
  check("GET / -> 200 with featured products", r.status === 200 && t.includes("Featured Products"), String(r.status));
  r = await get("/products"); t = await r.text();
  check("GET /products -> 200", r.status === 200 && t.includes("Explore Products"), String(r.status));
  r = await get("/products?q=second-hand%20calculus%20textbook&sort=price_asc"); t = await r.text();
  check("search + sort returns matching products", r.status === 200 && /Calculus Textbook/i.test(t), String(r.status));
  r = await get("/products?q=zzzzqqqq"); t = await r.text();
  check("search with no hits shows empty state", r.status === 200 && t.includes("No products found"));
  r = await get(`/products/${product.id}`); t = await r.text();
  check("GET /products/:id -> 200 with JSON-LD", r.status === 200 && t.includes("application/ld+json"), String(r.status));
  r = await get("/products/99999999"); t = await r.text();
  check("unknown product -> not-found UI", t.includes("Product not found") || r.status === 404, String(r.status));
  r = await get("/categories/books"); check("GET /categories/books -> 200", r.status === 200, String(r.status));
  r = await get("/categories/books/engineering/mechanics"); check("nested category -> 200", r.status === 200, String(r.status));
  r = await get("/categories/nope/zzz"); t = await r.text(); check("unknown category -> not-found UI", t.includes("Category not found") || r.status === 404, String(r.status));
  r = await get("/vendors"); check("GET /vendors -> 200", r.status === 200);
  r = await get("/vendors/campus-electronics"); check("GET /vendors/:slug -> 200", r.status === 200);
  r = await get("/vendors/does-not-exist"); t = await r.text(); check("unknown vendor -> not-found UI", t.includes("Store not found") || r.status === 404, String(r.status));
  r = await get("/help"); check("GET /help -> 200", r.status === 200);
  r = await get("/help/orders/refunds"); t = await r.text(); check("help article -> 200", r.status === 200 && t.includes("Orders and Refunds"));
  r = await get("/help/not/a/page"); t = await r.text(); check("unknown help article -> not-found UI", t.includes("Help article not found") || r.status === 404, String(r.status));
  r = await get("/robots.txt"); check("robots.txt", r.status === 200 && (await r.text()).includes("Disallow: /admin"));
  r = await get("/sitemap.xml"); t = await r.text(); check("sitemap.xml lists products", r.status === 200 && t.includes("/products/"));

  console.log("\nRedirects & rewrites");
  r = await get("/shop/5"); check("/shop/5 -> 308 /products/5", r.status === 308 && r.headers.get("location")?.endsWith("/products/5") === true, `${r.status} ${r.headers.get("location")}`);
  r = await get("/old-help/orders"); check("/old-help/* -> 308 /help/*", r.status === 308 && r.headers.get("location")?.endsWith("/help/orders") === true);
  r = await get("/s/campus-electronics"); check("/s/:slug rewrite serves the store", r.status === 200);

  console.log("\nAuthentication / authorisation");
  r = await get("/account"); check("/account without login -> redirect to /login?next=", r.status === 307 && (r.headers.get("location") ?? "").includes("/login?next=%2Faccount"), `${r.status} ${r.headers.get("location")}`);
  r = await get("/account/orders", { cookie: "garbage.token.value" }); check("tampered cookie is rejected", r.status === 307);
  r = await get("/account", { cookie: buyerTok }); check("buyer can open /account", r.status === 200, String(r.status));
  r = await get("/admin", { cookie: buyerTok }); check("buyer opening /admin -> 404", r.status === 404, String(r.status));
  r = await get("/vendor/dashboard", { cookie: buyerTok }); check("buyer opening /vendor -> 404", r.status === 404, String(r.status));
  r = await get("/admin", { cookie: vendorTok }); check("vendor opening /admin -> 404", r.status === 404, String(r.status));
  r = await get("/admin", { cookie: adminTok }); t = await r.text(); check("admin opens /admin", r.status === 200 && t.includes("Admin Dashboard"), String(r.status));
  r = await get("/vendor/dashboard", { cookie: vendorTok }); t = await r.text(); check("vendor opens dashboard", r.status === 200 && t.includes("Vendor Dashboard"), String(r.status));
  r = await get(`/account/orders/${myOrder.id}`, { cookie: buyerTok }); t = await r.text(); check("buyer opens OWN order", r.status === 200 && new RegExp(`Order #(<!-- -->)?${myOrder.id}`).test(t), String(r.status));
  r = await get(`/account/orders/${theirOrder.id}`, { cookie: buyerTok }); t = await r.text(); check("buyer opening SOMEONE ELSE's order -> 404", r.status === 404, String(r.status));
  r = await get(`/vendor/products/${ownedByV1.id}/edit`, { cookie: vendorTok }); check("vendor edits OWN product", r.status === 200, String(r.status));
  r = await get(`/vendor/products/${notOwnedByV1.id}/edit`, { cookie: vendorTok }); t = await r.text(); check("vendor editing ANOTHER vendor's product -> 404", r.status === 404, String(r.status));
  r = await get("/vendor"); check("/vendor redirects (config) to /vendor/dashboard", r.status === 307 && (r.headers.get("location") ?? "").endsWith("/vendor/dashboard"), `${r.status} ${r.headers.get("location")}`);

  console.log("\nRoute handlers");
  r = await get("/api/health"); let j = await r.json(); check("/api/health ok", r.status === 200 && j.status === "ok", JSON.stringify(j));
  r = await get("/api/products?q=calculus&limit=3"); j = await r.json(); check("/api/products returns cursor-paginated JSON", r.status === 200 && Array.isArray(j.items) && j.items.length === 3 && typeof j.nextCursor === "string", JSON.stringify(j).slice(0, 120));
  r = await get(`/api/products/${product.id}/stock`); j = await r.json(); check("/api/products/:id/stock", r.status === 200 && typeof j.stock === "number" && r.headers.get("cache-control")?.includes("no-store") === true);
  r = await get("/api/products/abc/stock"); j = await r.json(); check("stock with bad id -> 400 JSON error", r.status === 400 && j.error?.code === "bad_request", String(r.status));
  r = await get("/api/products/99999999/stock"); j = await r.json(); check("stock for missing product -> 404 JSON error", r.status === 404 && j.error?.code === "not_found", String(r.status));
  const post = (headers: Record<string, string>, body: string) => get("/api/revalidate", { method: "POST", headers: { "content-type": "application/json", ...headers }, body });
  r = await post({}, '{"tag":"products"}'); check("revalidate without secret -> 401", r.status === 401, String(r.status));
  r = await post({ "x-revalidate-secret": "wrong" }, '{"tag":"products"}'); check("revalidate with wrong secret -> 403", r.status === 403, String(r.status));
  r = await post({ "x-revalidate-secret": process.env.REVALIDATE_SECRET! }, "{not json"); check("revalidate with bad JSON -> 400", r.status === 400, String(r.status));
  r = await post({ "x-revalidate-secret": process.env.REVALIDATE_SECRET! }, "{}"); check("revalidate with empty body -> 400", r.status === 400, String(r.status));
  r = await post({ "x-revalidate-secret": process.env.REVALIDATE_SECRET! }, '{"tag":"products"}'); check("revalidate with secret -> 200", r.status === 200, String(r.status));
  r = await get("/files/..%2F..%2Fetc%2Fpasswd"); check("file route blocks path traversal", r.status === 404, String(r.status));

  await pool.end();
  console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll smoke checks passed ✔");
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
