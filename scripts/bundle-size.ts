/**
 * First-load JavaScript per page, measured the way a browser sees it.
 *
 * Fetches each page from a running server (`npm run build && npm start`), collects every
 * <script src="/_next/static/..."> in the HTML, downloads each chunk once and reports raw and gzip sizes.
 * It also lists the largest client chunks and which of our Client Components each one contains.
 *
 *   npm run bundle:size                       # against http://localhost:3000
 *   npm run bundle:size -- --base=https://...  # against a deployment
 *   npm run bundle:size -- --json=out.json     # also write the numbers to a file
 */
import "./_env";
import { gzipSync } from "node:zlib";
import { writeFileSync } from "node:fs";

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v ?? "true"];
  }),
);
const base = (args.base ?? "http://localhost:3000").replace(/\/$/, "");
const login = { email: "vendor1@campusmart.test" };

// Client Components we own: a marker string that survives minification (export names are stripped,
// so we look for distinctive literals from each file).
const markers: Record<string, RegExp> = {
  "SWR (library)": /revalidateOnFocus|dedupingInterval/,
  StockBadge: /Checking stock/,
  SearchBox: /search-box/,
  FilterPanel: /filters-toggle/,
  ProductForm: /stack-form|Like New/,
  "Zod (library)": /ZodError|\$ZodType|zod/,
  ReserveForm: /reserve-form/,
  ReviewForm: /review-form/,
  WishlistButton: /Save to wishlist|wishlist/i,
  ActiveNavigation: /active-navigation/,
};

const chunkCache = new Map<string, { raw: number; gzip: number; text: string }>();

async function chunk(src: string) {
  const hit = chunkCache.get(src);
  if (hit) return hit;
  const res = await fetch(base + src);
  const text = await res.text();
  const entry = { raw: Buffer.byteLength(text), gzip: gzipSync(text, { level: 9 }).length, text };
  chunkCache.set(src, entry);
  return entry;
}

async function page(path: string, cookie?: string) {
  const res = await fetch(base + path, { headers: cookie ? { cookie } : {}, redirect: "manual" });
  const html = await res.text();
  const srcs = [...new Set([...html.matchAll(/<script[^>]+src="([^"]+\.js)"/g)].map((m) => m[1]))].filter((s) =>
    s.startsWith("/_next/static/"),
  );
  let raw = 0;
  let gzip = 0;
  for (const s of srcs) {
    const c = await chunk(s);
    raw += c.raw;
    gzip += c.gzip;
  }
  return { path, status: res.status, scripts: srcs.length, raw, gzip, srcs };
}

/** Mints a vendor session (like scripts/smoke.ts) so vendor pages can be measured. Local only. */
async function vendorCookie(): Promise<string | undefined> {
  if (args.base && !args.base.includes("localhost")) return undefined;
  try {
    const { sql } = await import("drizzle-orm");
    const { db, pool } = await import("../src/db/client");
    const { signSession } = await import("../src/lib/session");
    const rows = await db.execute(sql`SELECT id FROM users WHERE email = ${login.email}`);
    await pool.end();
    const id = Number((rows.rows[0] as { id: number } | undefined)?.id);
    return id ? `cm_session=${await signSession({ sub: id, role: "vendor" })}` : undefined;
  } catch {
    return undefined;
  }
}

const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;

async function main() {
  const productId = args.product ?? (await firstProductId());
  const paths = ["/", "/products", `/products/${productId}`, "/vendors", "/help", "/login"];
  const cookie = await vendorCookie();
  if (cookie) paths.push("/vendor/products/new");

  const results = [];
  for (const p of paths) results.push(await page(p, cookie));

  console.log(`\nFirst-load JS (${base})\n`);
  console.log("Page".padEnd(28), "Status", "Scripts", "Raw".padStart(10), "Gzip".padStart(10));
  for (const r of results) {
    console.log(r.path.padEnd(28), String(r.status).padEnd(6), String(r.scripts).padStart(7), kb(r.raw).padStart(10), kb(r.gzip).padStart(10));
  }

  const shared = results.map((r) => new Set(r.srcs)).reduce((a, b) => new Set([...a].filter((x) => b.has(x))));
  const sharedGzip = [...shared].reduce((n, s) => n + chunkCache.get(s)!.gzip, 0);
  console.log(`\nShared by every page: ${shared.size} chunks, ${kb(sharedGzip)} gzip`);

  console.log("\nLargest chunks that are NOT shared by every page (where our Client Components live):\n");
  const own = [...chunkCache.entries()].filter(([s]) => !shared.has(s)).sort((a, b) => b[1].gzip - a[1].gzip).slice(0, 10);
  for (const [s, c] of own) {
    const has = Object.entries(markers).filter(([, re]) => re.test(c.text)).map(([n]) => n);
    const usedBy = results.filter((r) => r.srcs.includes(s)).map((r) => r.path);
    console.log(`${kb(c.gzip).padStart(9)}  ${s.split("/").pop()}  [${has.join(", ") || "-"}]  used by: ${usedBy.join(" ")}`);
  }

  if (args.json) {
    writeFileSync(
      args.json,
      JSON.stringify(
        { base, measuredAt: new Date().toISOString(), pages: results.map(({ path, status, scripts, raw, gzip }) => ({ path, status, scripts, raw, gzip })), sharedGzip },
        null,
        2,
      ),
    );
    console.log(`\nwrote ${args.json}`);
  }
}

async function firstProductId(): Promise<string> {
  const res = await fetch(`${base}/api/products?limit=1`);
  const body = (await res.json()) as { items?: { id: number }[] };
  return String(body.items?.[0]?.id ?? 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
