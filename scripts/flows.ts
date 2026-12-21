import "./_env";
import { sql } from "drizzle-orm";
import { db, pool } from "../src/db/client";

/**
 * Functional test of the Server Actions through the REAL running server (no mocks).
 * Each form is submitted exactly like a browser without JavaScript would: we fetch the page,
 * copy the hidden `$ACTION_*` inputs React renders, and POST multipart/form-data.
 *
 *   npm run build && npm start      (terminal 1)
 *   npm run flows                   (terminal 2)
 *
 * It creates its own vendor/buyer/product, so it does not depend on seed rows (it only needs
 * the seeded admin account). Safe to run repeatedly.
 */
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const PASSWORD = "Flows-Pass-123";
let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "  ✔" : "  ✘"} ${name}${ok ? "" : `   <-- ${detail}`}`);
  if (!ok) failed++;
};
const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class Browser {
  cookie = "";
  constructor(public label: string) {}
  async get(path: string) {
    return fetch(BASE + path, { redirect: "manual", headers: { cookie: this.cookie } });
  }
  async html(path: string) {
    return (await this.get(path)).text();
  }
  /** Submits the form on `page` whose HTML matches `marker`. */
  async submit(page: string, marker: RegExp, fields: Record<string, string | Blob> = {}, filename = "file") {
    const html = await this.html(page);
    const forms = [...html.matchAll(/<form[\s\S]*?<\/form>/g)].map((m) => m[0]);
    const form = forms.find((f) => marker.test(f));
    if (!form) throw new Error(`[${this.label}] no form matching ${marker} on ${page}`);
    const fd = new FormData();
    for (const m of form.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
      const name = /name="([^"]*)"/.exec(m[0])?.[1];
      const value = /value="([^"]*)"/.exec(m[0])?.[1] ?? "";
      if (name) fd.append(decode(name), decode(value));
    }
    for (const [k, v] of Object.entries(fields)) {
      if (Array.isArray(v)) continue;
      if (v instanceof Blob) fd.append(k, v, filename);
      else fd.set(k, v);
    }
    const res = await fetch(BASE + page, { method: "POST", body: fd, redirect: "manual", headers: { cookie: this.cookie, origin: BASE } });
    const set = res.headers.getSetCookie().find((c) => c.startsWith("cm_session="));
    if (set) this.cookie = set.split(";")[0]; // "cm_session=<jwt>"
    const body = res.status >= 300 && res.status < 400 ? "" : await res.text();
    return { status: res.status, location: res.headers.get("location") ?? "", body, setCookie: set };
  }
}

const PNG = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"));

async function main() {
  const stamp = Date.now();
  const tag = `Flowtest-${stamp}`;
  const vendorEmail = `flow-vendor-${stamp}@campusmart.test`;
  const buyerEmail = `flow-buyer-${stamp}@campusmart.test`;
  const buyer2Email = `flow-buyer2-${stamp}@campusmart.test`;
  const anon = new Browser("anon"), vendor = new Browser("vendor"), buyer = new Browser("buyer"), buyer2 = new Browser("buyer2"), admin = new Browser("admin");

  console.log(`\nServer Action flows against ${BASE}\n\nRegistration & login`);
  let r = await anon.submit("/register", /name="email"/, { name: "A", email: "nope", password: "short", role: "buyer" });
  check("register: invalid input shows field errors (no account created)", r.status === 200 && r.body.includes("Enter a valid email address") && r.body.includes("Password must be at least 8"), `${r.status}`);
  r = await anon.submit("/register", /name="email"/, { name: "Flow Vendor", email: vendorEmail, password: "onlyletters", role: "vendor", vendorName: "" });
  check("register: password needs a number; vendor needs a store name", r.body.includes("must contain a number") && r.body.includes("Store name must be at least 3"), "");
  r = await vendor.submit("/register", /name="email"/, { name: "Flow Vendor", email: vendorEmail, password: PASSWORD, role: "vendor", vendorName: `${tag} Store` });
  check("register vendor -> 303 + session cookie, lands on vendor dashboard", r.status === 303 && !!r.setCookie && r.location.endsWith("/vendor/dashboard"), `${r.status} ${r.location}`);
  r = await anon.submit("/register", /name="email"/, { name: "Dup", email: vendorEmail.toUpperCase(), password: PASSWORD, role: "buyer" });
  check("register: duplicate email (case-insensitive) rejected", r.body.includes("already exists"), `${r.status}`);
  r = await buyer.submit("/register", /name="email"/, { name: "Flow Buyer", email: buyerEmail, password: PASSWORD, role: "buyer" });
  check("register buyer -> 303 + cookie", r.status === 303 && !!r.setCookie, `${r.status}`);
  r = await buyer2.submit("/register", /name="email"/, { name: "Flow Buyer Two", email: buyer2Email, password: PASSWORD, role: "buyer" });

  const probe = new Browser("probe");
  r = await probe.submit("/login", /name="password"/, { email: buyerEmail, password: "wrong-password-1" });
  check("login: wrong password -> generic message", r.status === 200 && r.body.includes("Invalid email or password."), `${r.status}`);
  r = await probe.submit("/login", /name="password"/, { email: "ghost@campusmart.test", password: "whatever-123" });
  check("login: unknown email -> the SAME generic message (no enumeration)", r.body.includes("Invalid email or password."));
  r = await probe.submit("/login", /name="password"/, { email: buyerEmail, password: PASSWORD, next: "https://evil.example/steal" });
  check("login: open-redirect target is ignored (lands on /)", r.status === 303 && r.location === "/" || r.location === `${BASE}/`, r.location);
  r = await new Browser("p2").submit("/login", /name="password"/, { email: buyerEmail, password: PASSWORD, next: "//evil.example" });
  check("login: protocol-relative //evil is ignored", r.status === 303 && !r.location.includes("evil"), r.location);
  r = await new Browser("p3").submit("/login", /name="password"/, { email: buyerEmail, password: PASSWORD, next: "/products/5" });
  check("login: safe ?next=/products/5 is honoured", r.status === 303 && r.location.endsWith("/products/5"), r.location);
  const limited = new Browser("rl");
  let sawLimit = false;
  for (let i = 0; i < 7; i++) {
    const x = await limited.submit("/login", /name="password"/, { email: `ratelimit-${stamp}@campusmart.test`, password: `bad-password-${i}` });
    if (x.body.includes("Too many login attempts")) sawLimit = true;
  }
  check("login: rate limited after 5 failed attempts", sawLimit);

  console.log("\nAdmin approves the vendor");
  r = await admin.submit("/login", /name="password"/, { email: "admin@campusmart.test", password: "Password123!" });
  check("admin login -> /admin", r.status === 303 && r.location.endsWith("/admin"), r.location);
  const vendorRow = (await db.execute<{ id: number; status: string }>(sql`SELECT v.id, v.status FROM vendors v JOIN users u ON u.id=v.owner_id WHERE u.email=${vendorEmail}`)).rows[0];
  check("new vendor starts as pending", vendorRow.status === "pending", vendorRow.status);
  r = await vendor.submit("/vendor/products/new", /name="title"/, { title: `${tag} Pending Item`, description: "x", price: "100", stock: "1", categoryId: "1", condition: "New", intent: "publish" });
  r = await admin.submit("/admin/vendors", new RegExp(`name="vendorId" value="${vendorRow.id}"[\\s\\S]*value="approved"`), {});
  check("admin approves vendor", r.status === 303, `${r.status}`);
  check("vendor is approved in DB", (await db.execute<{ status: string }>(sql`SELECT status FROM vendors WHERE id=${vendorRow.id}`)).rows[0].status === "approved");

  console.log("\nVendor creates & edits a product (validation, upload, cache invalidation)");
  const cat = (await db.execute<{ id: number }>(sql`SELECT id FROM categories WHERE path='books/science'`)).rows[0].id;
  r = await vendor.submit("/vendor/products/new", /name="title"/, { title: "ab", price: "abc", stock: "-1", categoryId: String(cat), condition: "New", intent: "draft" });
  check("product form: validation errors for bad title/price/stock", r.status === 200 && r.body.includes("Title must be at least 3") && r.body.includes("valid price") && /Too small|greater than or equal|must be/i.test(r.body), `${r.status}`);
  const bad = await vendor.submit("/vendor/products/new", /name="title"/, { title: `${tag} Bad Upload`, price: "1000", stock: "1", categoryId: String(cat), condition: "Good", intent: "draft", images: new Blob(["<?php echo 1; ?>"], { type: "image/png" }) }, "evil.png");
  check("upload: file with fake .png extension but wrong content is rejected", bad.status === 200 && bad.body.includes("only JPEG, PNG or WebP"), `${bad.status}`);
  const big = await vendor.submit("/vendor/products/new", /name="title"/, { title: `${tag} Big Upload`, price: "1000", stock: "1", categoryId: String(cat), condition: "Good", intent: "draft", images: new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), new Uint8Array(2 * 1024 * 1024 + 10)]) }, "big.png");
  check("upload: file over 2 MB is rejected", big.body.includes("larger than 2 MB"), `${big.status}`);
  r = await vendor.submit("/vendor/products/new", /name="title"/, { title: `${tag} Textbook`, price: "1000", stock: "1", categoryId: String(cat), condition: "Good", intent: "publish", images: new Blob([PNG], { type: "image/png" }) }, "cover.png");
  check("create product with PNG upload -> 303 /vendor/products", r.status === 303 && r.location.endsWith("/vendor/products"), `${r.status} ${r.location} ${r.body.slice(0, 80)}`);
  const prod = (await db.execute<{ id: number; stock: number }>(sql`SELECT id, stock FROM products WHERE title=${`${tag} Textbook`}`)).rows[0];
  const img = (await db.execute<{ url: string }>(sql`SELECT url FROM product_images WHERE product_id=${prod.id}`)).rows[0];
  // Local disk -> "/files/<uuid>.png" served by our route; Vercel -> a Vercel Blob URL (object storage).
  const onBlob = !!img?.url.startsWith("https://") && new URL(img.url).hostname.endsWith(".public.blob.vercel-storage.com");
  check("product + image row stored", !!prod && (!!img?.url.startsWith("/files/") || onBlob), JSON.stringify(img));
  const served = await fetch(onBlob ? img.url : BASE + img.url);
  check(
    `uploaded image is served with image/png + nosniff (${onBlob ? "Vercel Blob" : "/files route"})`,
    served.status === 200 && served.headers.get("content-type") === "image/png" && served.headers.get("x-content-type-options") === "nosniff",
    `${served.status} ${served.headers.get("content-type")} nosniff=${served.headers.get("x-content-type-options")}`,
  );

  let html = await anon.html(`/products/${prod.id}`);
  check("published product page shows Rs. 1,000", html.includes("Rs. 1,000"));
  html = await anon.html(`/products?q=${encodeURIComponent(`${tag} Textbook`)}`);
  check("new product is searchable in the catalogue immediately (publish-now invalidated cache)", html.includes(`${tag} Textbook`));

  const editPage = `/vendor/products/${prod.id}/edit`;
  const editFields = { title: `${tag} Textbook`, description: "", stock: "1", categoryId: String(cat), condition: "Good" };
  r = await vendor.submit(editPage, /name="title"/, { ...editFields, price: "1234", intent: "publish" });
  html = await anon.html(`/products/${prod.id}`);
  check('"Publish now" edit is visible IMMEDIATELY (updateTag): Rs. 1,234', r.status === 303 && html.includes("Rs. 1,234"), `${r.status}`);
  r = await vendor.submit(editPage, /name="title"/, { ...editFields, price: "2345", intent: "save" });
  const first = (await anon.html(`/products/${prod.id}`)).includes("Rs. 2,345");
  let eventual = first;
  for (let i = 0; i < 12 && !eventual; i++) { await sleep(1000); eventual = (await anon.html(`/products/${prod.id}`)).includes("Rs. 2,345"); }
  check(`plain "Save" edit appears within the revalidate window (revalidateTag, ${first ? "instant" : "stale-while-revalidate"})`, eventual);

  console.log("\nReservation, stock and orders");
  r = await buyer.submit(`/products/${prod.id}`, /name="quantity"/, { quantity: "99" });
  check("reserve: quantity above max rejected", r.body.includes("at most 10"), `${r.status}`);
  r = await buyer.submit(`/products/${prod.id}`, /name="quantity"/, { quantity: "2" });
  check("reserve: asking for more than the stock -> clear message, stock untouched", r.body.includes("Only 1 left") && (await db.execute<{ stock: number }>(sql`SELECT stock FROM products WHERE id=${prod.id}`)).rows[0].stock === 1, r.body.slice(0, 60));
  const [a, b] = await Promise.all([
    buyer.submit(`/products/${prod.id}`, /name="quantity"/, { quantity: "1" }),
    buyer2.submit(`/products/${prod.id}`, /name="quantity"/, { quantity: "1" }),
  ]);
  const winners = [a, b].filter((x) => x.status === 303 && x.location.includes("/account/orders/"));
  const losers = [a, b].filter((x) => x.status === 200 && /out of stock|Only 0|no longer available/i.test(x.body));
  check("two buyers race for the LAST unit over HTTP: exactly one wins, one gets a clear message", winners.length === 1 && losers.length === 1, `${a.status}/${b.status}`);
  const stockNow = (await db.execute<{ stock: number }>(sql`SELECT stock FROM products WHERE id=${prod.id}`)).rows[0].stock;
  check("stock is exactly 0 (never negative)", stockNow === 0, String(stockNow));
  const stockApi = await (await fetch(`${BASE}/api/products/${prod.id}/stock`)).json();
  check("stock API reports out of stock", stockApi.stock === 0 && stockApi.available === false);
  const orderId = Number(winners[0].location.match(/orders\/(\d+)/)![1]);
  const winnerBrowser = a.status === 303 ? buyer : buyer2;
  const loserBrowser = a.status === 303 ? buyer2 : buyer;
  html = await winnerBrowser.html(`/account/orders/${orderId}?reserved=1`);
  check("winner sees their reserved order", html.includes("Reserved!") && html.includes(`${tag} Textbook`));
  const lost = await loserBrowser.get(`/account/orders/${orderId}`);
  check("the other buyer cannot open that order (404)", lost.status === 404, String(lost.status));

  r = await vendor.submit("/vendor/orders", new RegExp(`name="orderId" value="${orderId}"[\\s\\S]*value="confirmed"`), { status: "confirmed" });
  check("vendor confirms the order", r.status === 200 && r.body.includes(`Order #${orderId} marked confirmed`) || (await db.execute<{ status: string }>(sql`SELECT status FROM orders WHERE id=${orderId}`)).rows[0].status === "confirmed");
  r = await vendor.submit("/vendor/orders", new RegExp(`name="orderId" value="${orderId}"[\\s\\S]*value="completed"`), { status: "completed" });
  check("vendor completes the order", (await db.execute<{ status: string }>(sql`SELECT status FROM orders WHERE id=${orderId}`)).rows[0].status === "completed");
  r = await vendor.submit("/vendor/orders", new RegExp(`name="orderId" value="${orderId}"`), { status: "cancelled" }).catch((e) => ({ status: 0, body: String(e) } as never));
  check("a completed order has no further actions (cannot be cancelled)", (await db.execute<{ status: string }>(sql`SELECT status FROM orders WHERE id=${orderId}`)).rows[0].status === "completed");

  console.log("\nReviews & moderation");
  r = await loserBrowser.submit(`/products/${prod.id}`, /name="rating"/, {}).catch(() => null as never);
  check("buyer without a completed order gets NO review form", r === null);
  r = await winnerBrowser.submit(`/products/${prod.id}`, /name="rating"/, { rating: "", body: "ok" });
  check("review: rating and length validated", r.body.includes("Choose a rating") && r.body.includes("at least 5 characters"), `${r.status}`);
  r = await winnerBrowser.submit(`/products/${prod.id}`, /name="rating"/, { rating: "5", body: "Exactly as described, quick hand-over." });
  check("review posted", r.body.includes("Your review has been posted") || (await db.execute<{ n: number }>(sql`SELECT count(*)::int n FROM reviews WHERE product_id=${prod.id}`)).rows[0].n === 1, `${r.status}`);
  check("review appears on the product page", (await anon.html(`/products/${prod.id}`)).includes("Exactly as described"));
  const rev = (await db.execute<{ id: number }>(sql`SELECT id FROM reviews WHERE product_id=${prod.id}`)).rows[0];
  const afterReview = await winnerBrowser.html(`/products/${prod.id}`);
  check("buyer who already reviewed no longer sees the form", !/name="rating"/.test(afterReview));
  r = await admin.submit("/admin/reports", new RegExp(`name="reviewId" value="${rev.id}"`), {});
  check("admin removes the review", (await db.execute<{ n: number }>(sql`SELECT count(*)::int n FROM reviews WHERE product_id=${prod.id}`)).rows[0].n === 0);

  console.log("\nCancel restocks; suspension hides the store");
  const prod2Stock = 2;
  await vendor.submit("/vendor/products/new", /name="title"/, { title: `${tag} Notebook`, price: "300", stock: String(prod2Stock), categoryId: String(cat), condition: "New", intent: "publish" });
  const p2 = (await db.execute<{ id: number }>(sql`SELECT id FROM products WHERE title=${`${tag} Notebook`}`)).rows[0].id;
  r = await buyer.submit(`/products/${p2}`, /name="quantity"/, { quantity: "2" });
  const o2 = Number(r.location.match(/orders\/(\d+)/)![1]);
  check("reserve 2 of 2 -> stock 0", (await db.execute<{ stock: number }>(sql`SELECT stock FROM products WHERE id=${p2}`)).rows[0].stock === 0);
  r = await buyer.submit(`/account/orders/${o2}`, /Cancel reservation/, {});
  check("buyer cancels the reservation -> stock restored to 2", (await db.execute<{ stock: number }>(sql`SELECT stock FROM products WHERE id=${p2}`)).rows[0].stock === prod2Stock && (await db.execute<{ status: string }>(sql`SELECT status FROM orders WHERE id=${o2}`)).rows[0].status === "cancelled");
  r = await admin.submit("/admin/vendors", new RegExp(`name="vendorId" value="${vendorRow.id}"[\\s\\S]*value="suspended"`), {});
  html = await anon.html(`/products?q=${encodeURIComponent(tag)}`);
  check("suspending a vendor hides all their products immediately", html.includes("No products found"), "still visible");
  const storeRes = await anon.get(`/vendors/${(await db.execute<{ slug: string }>(sql`SELECT slug FROM vendors WHERE id=${vendorRow.id}`)).rows[0].slug}`);
  check("suspended vendor's store page is not found", (await storeRes.text()).includes("Store not found"));

  // clean up everything this run created
  await db.execute(sql`DELETE FROM orders WHERE buyer_id IN (SELECT id FROM users WHERE email LIKE ${`flow-%-${stamp}@campusmart.test`})`);
  await db.execute(sql`DELETE FROM products WHERE vendor_id=${vendorRow.id}`);
  await db.execute(sql`DELETE FROM users WHERE email LIKE ${`flow-%-${stamp}@campusmart.test`}`);
  await pool.end();
  console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll flow checks passed ✔");
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
