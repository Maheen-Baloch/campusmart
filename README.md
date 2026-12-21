# CampusMart: multi-vendor campus marketplace

CSC337 Advanced Web Technologies, course project (Next.js 16 App Router, TypeScript, PostgreSQL).

Buyers browse and **reserve** items, vendors manage storefronts and orders, admins approve vendors and moderate content.

| | |
|---|---|
| Framework | Next.js 16.5 (App Router, **Cache Components**, `proxy.ts`), React 19 |
| Database | PostgreSQL 16 + Drizzle ORM (`pg` driver), SQL migrations in `drizzle/` |
| Auth | Own implementation: bcrypt password hashes, signed JWT in an HTTP-only cookie (`jose`) |
| Validation | Zod (shared by client forms, Server Actions and Route Handlers) |
| Tests | Vitest (57 unit + DB integration tests), Playwright (e2e), HTTP smoke + flow scripts |

**Deployed URL:** https://campusmart-chi.vercel.app (Vercel + Neon Postgres + Vercel Blob; seeded with the same demo data and accounts as below)
**Repository:** https://github.com/Maheen-Baloch/campusmart

---

## 1. Quick start (local)

Requirements: Node 20.9+ (22 recommended), Docker (or any PostgreSQL 14+).

```bash
npm install
cp .env.example .env.local        # then edit SESSION_SECRET and REVALIDATE_SECRET
docker compose up -d db           # PostgreSQL 16 with pg_stat_statements preloaded
npm run db:setup                  # applies migrations + seeds demo data (about 2 seconds)
npm run dev                       # http://localhost:3000
```

> **The database must be running (and seeded) before `npm run build`.**
> Pages such as `/products/[id]` and `/categories/...` are pre-built at build time and read from the database.

Production-style run:

```bash
npm run build && npm start
```

### Demo accounts (all use password `Password123!`)

| Role | Email |
|---|---|
| Admin | `admin@campusmart.test` |
| Vendor (approved, "Campus Electronics") | `vendor1@campusmart.test` |
| Vendor (pending approval) | `vendor49@campusmart.test` |
| Buyer | `buyer1@campusmart.test` (has order history) |

### Seed data

`npm run db:seed` resets and fills: **500 users** (1 admin, 50 vendor owners, 449 buyers), **50 vendors**
(46 approved, 2 suspended, 2 pending), a 3-level category tree (32 nodes), **2,000 products** (about 1,800 published),
**5,000 orders** (about 6,300 order lines), ~1,900 reviews and 2,500 wishlist rows.
It uses a fixed random seed, so the numbers in `docs/REPORT.md` are reproducible.

## 2. Environment variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Connection string used by the running app. **On serverless use the pooled URL** (Neon `-pooler` host, Supabase pgbouncer on port 6543). |
| `DIRECT_URL` | Direct (non-pooled) URL used only by migrations/seed. Optional locally. |
| `DB_POOL_MAX` | Max connections per app instance (default 10; use 1-3 on serverless). |
| `SLOW_QUERY_MS` | Queries slower than this are logged as warnings (default 200). |
| `SESSION_SECRET` | 32+ random characters, signs session cookies. `openssl rand -base64 48` |
| `REVALIDATE_SECRET` | Shared secret for `POST /api/revalidate` (header `x-revalidate-secret`). |
| `UPLOAD_DIR` | Where vendor images are stored (default `./uploads`). Mount a persistent volume in production. |
| `NEXT_PUBLIC_SITE_URL` | Public base URL (metadata, sitemap, JSON-LD). **Use `https://...` in production**: it also turns on the cookie `Secure` flag. |
| `LOG_LEVEL` | `debug`, `info` (default), `warn`, `error`. |

Only `NEXT_PUBLIC_*` values can reach the browser; the build output was verified to contain none of the secrets.

## 3. Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js dev server / production build / production server |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript (strict) |
| `npm test` | Vitest: unit tests **and** PostgreSQL integration tests (they skip themselves if no DB is reachable) |
| `npm run test:e2e` | Playwright end-to-end (register, browse, reserve, view order; role gates; mobile layout). First time: `npx playwright install chromium` |
| `npm run smoke` | ~45 HTTP checks against a running server: public pages, redirects/rewrites, auth + ownership 404s, route handlers |
| `npm run flows` | Drives every Server Action through the real server like a no-JS browser: register/login, vendor approval, uploads, cache invalidation, reservation race, reviews, moderation |
| `npm run test:concurrency` | **Concurrent reservation demo**: `-- --buyers=50 --stock=1` |
| `npm run bench:pagination` | OFFSET vs keyset (`-- --scale=100` simulates 181k products, rolled back) |
| `npm run bench:nplus1` | Query counts for naive vs fixed catalogue and order history |
| `npm run bench:explain` | `EXPLAIN ANALYZE` with and without the secondary indexes (`-- --plans` prints full plans) |
| `npm run db:stats` | Top queries from `pg_stat_statements` |
| `npm run analyze` | Turbopack bundle analyzer (`next analyze`) |
| `npm run bundle:size` | First-load JS per page (gzip) from a running server, and which Client Components each chunk contains (`-- --base=https://...` for a deployment) |
| `npm run images` / `check:images` | Regenerate the product/shop/category pictures / verify every referenced image exists |
| `npm run db:generate` | Generate a new migration after editing `src/db/schema.ts` |

`smoke` and `flows` need the server running (`npm run build && npm start` in another terminal).

## 4. Pictures (products, shops, categories)

Every product type, shop and top-level category has its own picture, drawn in code (no stock photos, no downloads):

| Where | What | Files |
|---|---|---|
| Products | One illustration per product type (101 types) in two views | `public/products/<type>.webp`, `<type>-b.webp` |
| Shops | A storefront for each of the 50 seeded shops (own colours + goods in the window) | `public/vendors/shop-1.webp` … `shop-50.webp` |
| Categories | Tiles on the home page | `public/categories/<slug>.webp` |
| New vendors / missing pictures | Generic storefront / placeholder | `public/vendors/default.webp`, `public/products/placeholder.webp` |

The images are already generated and committed. To change them:

* **Use your own photos:** save a file with the same name (e.g. `public/products/football.webp`, `public/vendors/shop-3.webp`). Any size works; 4:3 landscape looks best. Vendors can also upload photos per product in the app.
* **Redraw the generated art:** edit `scripts/generate-images.ts` and run `npm run images` (about 30 s). Product types and shop themes are defined in `scripts/_catalog.ts`, shared with the seed script.
* **Check nothing is missing:** `npm run check:images` confirms every picture referenced in the database exists.

Run `npm run db:seed` after changing `_catalog.ts` so the database points at the right files.

## 5. Project layout

```
src/
  app/
    layout.tsx  template.tsx  loading.tsx  error.tsx  global-error.tsx  not-found.tsx
    sitemap.ts  robots.ts
    (marketing)/  /  and  /help/[[...slug]]                         public shell, SSG + ISR
    (shop)/       /products  /products/[id]  /categories/[...path]  /vendors  /vendors/[slug]
    (auth)/       /login  /register                                 minimal centred layout
    (buyer)/account/...                                              sidebar layout, SSR, login required
    (vendor)/vendor/...                                              own header + sidebar, role = vendor
    (admin)/admin/...                                                own header + sidebar, role = admin
    api/  health  products  products/[id]/stock  revalidate
    files/[name]                                                     serves uploaded images
  actions/      Server Actions (auth, products, orders, social, admin)
  components/   shared UI + the 'use client' islands
  db/           schema, pool, cached.ts ('use cache' reads), queries/, orders.ts (transactions), seed helpers
  lib/          session, dal (authorisation), validation (Zod), money, upload, rate-limit, logger, ...
  proxy.ts      first-level route protection
drizzle/        SQL migrations     scripts/  seed, benchmarks, smoke/flow tests     tests/  unit + e2e
docs/REPORT.md  technical report draft (evidence, tables, diagrams)
```

## 6. How the main requirements are met

* **Rendering matrix, caching, on-demand revalidation:** see `docs/REPORT.md` section 3.
* **Two-level protection:** `src/proxy.ts` (cookie + role + `?next=`) and `src/lib/dal.ts` (every page, action and handler re-checks the database; ownership is part of each SQL `WHERE`).
* **Safe reservation:** `src/db/orders.ts` (one transaction, conditional `UPDATE ... WHERE stock >= qty`, check the row count). Proven by `tests/unit/reservations.integration.test.ts`, `npm run test:concurrency` and the HTTP race in `npm run flows`.
* **Uploads:** magic-byte sniffing, 2 MB each, max 5 per product, random UUID file names, served by `/files/[name]`, displayed with `next/image`.

## 7. Deploying (how production was set up)

Production runs on **Vercel** at https://campusmart-chi.vercel.app. Full details and verification evidence: `docs/REPORT.md` section 6.7.

1. `vercel link` (project `campusmart`).
2. Database: `vercel integration add neon` (free plan, region `iad1`, next to the functions). This adds `DATABASE_URL` (the **pooled** `-pooler` host) and `DATABASE_URL_UNPOOLED` to the project.
3. Migrate and seed once from a dev machine over the **direct** URL: `DIRECT_URL=<unpooled> DATABASE_URL=<unpooled> npm run db:setup`.
4. Uploads: `vercel blob create-store campusmart-images --access public` (adds `BLOB_READ_WRITE_TOKEN`). `src/lib/upload.ts` switches to Blob automatically when that variable is set, because Vercel functions have no persistent disk.
5. Production variables (`vercel env add <NAME> production`): `SESSION_SECRET` and `REVALIDATE_SECRET` (sensitive, new random values), `NEXT_PUBLIC_SITE_URL=https://campusmart-chi.vercel.app` (also enables the `Secure` cookie flag), `DB_POOL_MAX=3`, `SLOW_QUERY_MS=200`, `LOG_LEVEL=info`.
6. `vercel deploy --prod`. The build reaches Neon to prerender product/category/vendor pages.
7. Verify: `curl https://campusmart-chi.vercel.app/api/health`, then `BASE_URL=https://campusmart-chi.vercel.app DATABASE_URL=<unpooled> npm run flows` (41 checks incl. "Publish now" invalidation, Blob upload and the reservation race; all pass), or revalidate by hand:
   `curl -X POST $URL/api/revalidate -H "x-revalidate-secret: $REVALIDATE_SECRET" -H "content-type: application/json" -d '{"tag":"products"}'`.

**Neon tooling for coding agents** (optional): this repo includes the Neon agent skill (`.claude/skills/neon`, `skills-lock.json`) and a project-level Neon MCP server in `.mcp.json` (OAuth, no key in the file, pinned to the production Neon project). Teammates get a sign-in prompt the first time their agent uses it.

## 8. Known limitations

See `docs/REPORT.md` section 8. In short: the login rate limiter is in-memory (per instance), and images removed from a product stay in Blob storage.
