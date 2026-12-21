# CampusMart: Technical Report (draft)

> **How to use this draft.** Everything below was produced from the code in this repository and measured on the seeded database.
> Items marked **TODO (team)** are things only your team can do (screenshots, screen recording, contribution statement). Convert to PDF (10 to 15 pages) after adding screenshots. Section 11 is the AI-use declaration the
> lab paper requires (section 13): complete it honestly, and make sure every member can explain the code.

## 1. Architecture

```mermaid
flowchart LR
  B[Browser<br/>React 19 islands] -->|HTML + RSC stream| N
  subgraph N[Next.js 16 server]
    P[proxy.ts<br/>cookie + role gate] --> R[Server Components<br/>+ DAL checks]
    R --> C[(Cache Components<br/>'use cache' + tags)]
    A[Server Actions<br/>Zod + auth + ownership]
    H[Route Handlers<br/>/api/*  /files/*]
  end
  R --> DB[(PostgreSQL<br/>pooled connection)]
  A --> DB
  H --> DB
  A -->|updateTag / revalidateTag| C
  A --> FS[(Upload storage<br/>local volume or S3)]
  B -->|SWR poll 10s| H
  WH[Admin tool / webhook] -->|POST /api/revalidate + secret| H
```

* **Client:** mostly static HTML; small interactive islands (search, filters, stock badge, forms).
* **Next.js server:** `proxy.ts` is the first gate. Server Components read through a Data Access Layer (DAL) that re-checks the session against the database.
  Public reads go through `'use cache'` functions, shared by all visitors and invalidated by tag.
* **PostgreSQL:** accessed through one pooled `pg` connection pool per instance (see 6.4).
* **Storage:** images on local disk (`UPLOAD_DIR`), served by `/files/[name]`; swap `src/lib/upload.ts` for S3/Blob on serverless.

## 2. App folder tree, route groups, layouts, special files

```
src/app
├─ layout.tsx            root: <html lang>, Geist font (next/font, self-hosted), metadata template + metadataBase
├─ template.tsx          re-mounted on EVERY navigation: replays a page-enter animation (see 2.1)
├─ loading.tsx  error.tsx  global-error.tsx  not-found.tsx   root fallbacks
├─ sitemap.ts  robots.ts
├─ (marketing)/          public shell (header with search, footer)
│  ├─ layout.tsx  page.tsx (/)
│  └─ help/[[...slug]]/page.tsx  + loading.tsx + not-found.tsx
├─ (shop)/               same shell, separate group for the catalogue
│  ├─ layout.tsx
│  ├─ products/page.tsx  loading.tsx
│  ├─ products/[id]/page.tsx  loading.tsx  not-found.tsx  _components/ProductActions.tsx, Reviews.tsx   <- private folder
│  ├─ categories/[...path]/page.tsx  loading.tsx  not-found.tsx
│  └─ vendors/page.tsx  loading.tsx  vendors/[slug]/page.tsx  loading.tsx  not-found.tsx
├─ (auth)/               minimal centred layout, no header
│  └─ layout.tsx  loading.tsx  login/page.tsx  register/page.tsx
├─ (buyer)/              public shell + account sidebar
│  ├─ layout.tsx
│  └─ account/ layout.tsx (sidebar + auth gate)  loading.tsx  error.tsx  page.tsx  orders/…  orders/[orderId]/(page, not-found)  wishlist/
├─ (vendor)/             compact header; sidebar persists across the area
│  ├─ layout.tsx
│  └─ vendor/ layout.tsx (sidebar + vendor gate)  loading.tsx  error.tsx  dashboard/  products/  products/new  products/[id]/edit  orders/
├─ (admin)/              compact header + sidebar
│  ├─ layout.tsx
│  └─ admin/ layout.tsx  loading.tsx  error.tsx  page.tsx  vendors/  products/  orders/  users/  reports/
├─ api/ health/  products/  products/[id]/stock/  revalidate/        Route Handlers
└─ files/[name]/route.ts                                             uploaded-image server
```

**Why route groups:** `(marketing)`, `(shop)`, `(auth)`, `(buyer)`, `(vendor)`, `(admin)` give different layouts (public shell, minimal auth, area sidebars) without changing URLs.
**Layouts that persist:** the sidebar lives in `account/layout.tsx`, `vendor/layout.tsx`, `admin/layout.tsx`, so it is not re-rendered when moving between pages of that area; the active link uses `aria-current="page"`.
**Special files:** `loading.tsx` gives each major segment an instant skeleton; `error.tsx` boundaries use the new `retry()` API; `not-found.tsx` exists for product, category, vendor, help article, order and vendor-edit; `global-error.tsx` catches root-layout failures.

### 2.1 Why `template.tsx`

The root template wraps every page in a `div` with a fade-in animation. A **layout** keeps its DOM and state between navigations,
so the animation would run once on the first page and never again. A **template** gets a new key per navigation, so React re-mounts its
children and the CSS animation replays (disabled under `prefers-reduced-motion`).

### 2.2 Redirects vs rewrite (`next.config.ts`)

| Rule | Type | Why |
|---|---|---|
| `/shop/:id` → `/products/:id` | **Permanent redirect (308)** | The old URL is retired. The browser URL must change and search engines should transfer ranking to the new address. |
| `/old-help/:path*` → `/help/:path*` | **Permanent redirect (308)** | Same reason: content moved. |
| `/s/:slug` → `/vendors/:slug` | **Rewrite** | A short, shareable alias: the visitor keeps seeing `/s/campus-electronics` while the server renders the vendor page. No new canonical URL is wanted (the page declares `/vendors/:slug` as canonical). |
| `/vendor` → `/vendor/dashboard` | Temporary redirect (307) | A convenience that could change; not a content move. |

## 3. Rendering strategy matrix

Next.js 16 with **Cache Components** (`cacheComponents: true`): dynamic work sits behind `<Suspense>`; cached reads use `'use cache'` with `cacheLife` (time) and `cacheTag` (on-demand).
Build output (`npm run build`), abridged. `◐` = prerendered static shell with dynamic streamed content, `ƒ` = dynamic:

```
┌ ◐ /                                   1m   1d       <- ISR 60 s
├ ◐ /help, /help/orders/refunds … (9)                 <- SSG
├ ◐ /categories/books, /electronics … (6+) 1m   1d     <- top-level pre-built
├ ◐ /products                           1h   1d
├ ◐ /products/1891 … (50 pre-built)     1m   1d
├ ◐ /vendors                            1m   1d
├ ◐ /vendors/campus-electronics … (20)  1m   1d
├ ◐ /account … /vendor/… /admin/…                      <- dynamic content behind Suspense
├ ƒ /api/health  /api/products  /api/products/[id]/stock  /api/revalidate  /files/[name]
└ ○ /robots.txt   ○ /sitemap.xml        1h   1d
```
**TODO (team):** paste a screenshot of your own `npm run build` output here.

| Page | Strategy | Justification |
|---|---|---|
| `/help/[[...slug]]` | **SSG** | Content is fixed in code and identical for everyone, so it is generated once with `generateStaticParams` (index + 7 articles + catch-all shell). Zero server cost, best SEO and speed. |
| `/` | **ISR, 60 s** | Featured products and category counts change as vendors publish, but need not be real-time. `getHomeData()` is `'use cache'` with `cacheLife({revalidate: 60})`, tagged `home/products/categories`, so the page is served instantly and refreshed in the background at most once a minute. |
| `/vendors`, `/vendors/[slug]` | **ISR, 60 s + tag** | Public, SEO-relevant, identical for all visitors. 20 stores are pre-built; others are built on first visit. Tags `vendors` and `vendor:<slug>` let suspension/approval expire them immediately. |
| `/products` | **ISR + on-demand (data level)** | Search/filter/sort come from the URL, and reading `searchParams` is request-time by definition, so the *shell* is static and results stream in. The expensive part, the DB query, is a `'use cache'` function keyed by the normalised filters, refreshed every 60 s and expired by tag `products`. See note below. |
| `/products/[id]` | **ISR + on-demand** | The 50 most-reviewed products are pre-built, the rest on first request. Tags `products` + `product:<id>`. Edits use `revalidateTag(…, "max")` (stale-while-revalidate, visible within the 60 s window) and **Publish now** uses `updateTag` (visible immediately). |
| `/categories/[...path]` | **ISR** | Top-level categories pre-built via `generateStaticParams`; deeper paths (e.g. `books/engineering/mechanics`) are generated on first request and then cached. Tags `categories` and `category:<path>` (ancestors invalidated too). |
| `/account/*`, `/vendor/*`, `/admin/*` | **SSR (dynamic)** | Per-user data from cookies. Never cached or shared; every read is scoped by the logged-in user's id. The area layout shows its sidebar instantly and streams the gated content. |
| Live stock badge | **CSR** | `StockBadge` (SWR, polls `/api/products/:id/stock` every 10 s, `no-store`). Stock changes with every reservation, so it must not be baked into the cached page. |
| Reviews list | **Streamed SSR in a static page** | `<Suspense fallback={<ReviewsSkeleton/>}>` around an uncached query, so the product shell (title, price, images) is never blocked by reviews. The per-user buttons (reserve, wishlist) stream the same way. |

**Note on `/products`.** The lab asks for ISR on the catalogue, but filtering by URL parameters makes a page request-time in any Next.js version. We therefore
cache at the data layer (identical result as ISR from the database's point of view: a hot, tag-invalidated result) and keep the static shell. *Discuss with your instructor whether this satisfies M2.2.*

**Cache invalidation (M2.5).** `src/lib/revalidate.ts` maps a change to tags: `products`, `home`, `product:<id>`, `vendor:<slug>`, `vendors`, and `category:<path>` plus each ancestor.
Create/edit/delete product, vendor approval/suspension, order cancellation (restock), reviews and admin removals all call it.
`scripts/flows.ts` proves it over HTTP: a "Publish now" edit shows the new price immediately, a plain "Save" appears within the revalidate window, a new product is searchable immediately,
and suspending a vendor removes their products from the catalogue at once. **TODO (team): screen-record the same scenario for the demo video.**

## 4. Server / Client component boundaries

Everything not listed here is a Server Component.

| Client Component | Why it needs `'use client'` |
|---|---|
| `SearchBox` | Debounced input, `useRouter`/`useSearchParams`, fetch for suggestions |
| `FilterPanel` | Local drawer state, builds the URL on submit |
| `StockBadge` | SWR polling in the browser (the CSR requirement) |
| `WishlistButton` | `useOptimistic` + `useTransition` for instant feedback |
| `ReserveForm`, `ReviewForm` | `useActionState` to show validation errors / stock conflicts inline |
| `LoginForm`, `RegisterForm`, `ProductForm`, `OrderStatusForm` | `useActionState` (field errors, preserved input); `RegisterForm` also toggles the vendor field |
| `SubmitButton` | `useFormStatus` pending state |
| `ActiveNavigation`, `AreaSidebar` | `usePathname` for `aria-current` |
| `ErrorView` | Error boundaries must be Client Components |

All forms are real `<form action>` elements, so they also work with JavaScript disabled (this is how `scripts/flows.ts` tests them).

## 5. Database

```mermaid
erDiagram
  users ||--o| vendors : owns
  users ||--o{ orders : places
  users ||--o{ reviews : writes
  users ||--o{ wishlist_items : saves
  vendors ||--o{ products : sells
  categories ||--o{ categories : "parent"
  categories ||--o{ products : contains
  products ||--o{ product_images : has
  products ||--o{ order_items : "ordered in"
  products ||--o{ reviews : receives
  products ||--o{ wishlist_items : "saved in"
  orders ||--|{ order_items : contains
```

* Money is stored as **integer minor units** (`price_cents`, paisa); formatting happens only at the edge.
* Constraints in the database, not just in code: `price_cents > 0`, `stock >= 0`, `rating between 1 and 5`, `quantity > 0`, one review per (product, user), unique case-insensitive email, one store per owner.
* `categories.path` (e.g. `books/engineering/mechanics`) is unique and drives `/categories/[...path]` lookups and subtree filtering.

### 5.1 Indexes (and why)

| Index | Serves |
|---|---|
| `products_pub_created_idx (created_at DESC, id DESC) WHERE status='published'` (partial) | Default catalogue sort + keyset pagination |
| `products_pub_price_idx (price_cents, id) WHERE status='published'` (partial) | Price sort / keyset |
| `products_category_status_idx (category_id, status)` | Category filter, FK |
| `products_vendor_status_idx (vendor_id, status)` | Vendor store + dashboard |
| `products_title_trgm_idx GIN (title gin_trgm_ops)` | `ILIKE '%word%'` search (pg_trgm) |
| `orders_buyer_created_idx (buyer_id, created_at DESC, id DESC)` | "My orders" |
| `order_items_order_idx`, `order_items_product_idx` | Order detail; vendor order lists and sales aggregates |
| `reviews_product_created_idx (product_id, created_at DESC)` + unique `(product_id, user_id)` | Review list; one review per buyer |

## 6. Performance evidence (measured on the seeded data: 2,000 products, 5,000 orders)

Reproduce with `npm run bench:explain`, `bench:nplus1`, `bench:pagination`. PostgreSQL 16, local machine, so compare **ratios**, not absolute milliseconds.

### 6.1 EXPLAIN ANALYZE before/after (secondary indexes dropped inside a rolled-back transaction vs present)

| Query | Without indexes | With indexes | Plan change |
|---|---|---|---|
| Q1 newest published, page 1 | 8.525 ms | **0.031 ms** (≈275×) | Seq Scan → Index Scan `products_pub_created_idx` (partial) |
| Q6 category filter, cheapest first | 9.350 ms | **0.031 ms** (≈300×) | Seq Scan → Index Scan `products_category_status_idx` |
| Q4 vendor sales aggregate | 14.896 ms | 10.302 ms (1.4×) | Seq Scan products → Bitmap scan via vendor index |
| Q3 buyer order history | 3.669 ms | 1.969 ms (1.9×) | Seq Scan orders → Bitmap scan `orders_buyer_created_idx` |
| Q5 reviews of one product | 1.536 ms | 0.760 ms (2.0×) | uses `reviews_product_created_idx` |
| Q2 title search (2 words) | 9.180 ms | 8.296 ms (1.1×) | Seq Scan → Bitmap Index Scan `products_title_trgm_idx` |

Honest reading: at 2,000 rows the big wins are the two partial/composite indexes on the hot catalogue paths. The trigram index barely helps *here* because the
search words match hundreds of rows, but unlike a sequential scan its cost does not grow with table size for selective terms. `npm run bench:explain -- --plans` prints full plans.

### 6.2 N+1 (query counts)

| Page | Naive | Fixed |
|---|---|---|
| Catalogue (24 cards: vendor, category, image, rating each) | **97 queries**, 85 ms | **2 queries**, 29 ms (`JOIN` + `LATERAL` + one count) |
| Buyer order history (23 orders with items) | **24 queries**, 27 ms | **1 query**, 3 ms (`json_agg`) |

### 6.3 Keyset vs OFFSET (page size 12, median of 15 runs, `--scale=100` = 181,000 published products)

| Page | OFFSET | Keyset | Speed-up |
|---|---|---|---|
| 1 | 0.67 ms | 0.55 ms | 1.2× |
| 100 | 1.46 ms | 0.60 ms | 2.4× |
| 1,000 | 8.53 ms | 0.50 ms | 17× |
| 5,000 | 53.29 ms | 0.54 ms | 99× |
| 15,000 | 127.43 ms | 0.63 ms | **204×** |

OFFSET must read and discard every skipped row; keyset seeks directly to `(created_at, id) < cursor` using the index, so its cost is flat. Cursors are opaque and validated; `prev` runs the same query in reverse and flips the rows.

### 6.4 Connection pooling

`src/db/client.ts` keeps **one `pg.Pool` per server instance** (cached on `globalThis` to survive dev hot reloads), with `max = DB_POOL_MAX`.
On serverless hosts every concurrent function instance has its own pool, so total connections = instances × max, while PostgreSQL only allows about 100.
Use the provider's **pooled** string (Neon `-pooler`, Supabase pgbouncer 6543) for `DATABASE_URL`: the external pooler multiplexes thousands of short-lived function connections onto a few real ones.
Migrations use `DIRECT_URL`, because transaction-mode poolers do not support session features that migrations rely on.

### 6.5 Monitoring (M4.4)

* **Structured logs:** `src/lib/logger.ts` (JSON lines), `timed()` wraps actions/handlers and logs `durationMs`; `instrumentation.ts` logs every unhandled request error with route and digest.
* **Slow queries:** `src/db/instrument.ts` patches `pg.Client.query` once, so every query is timed and anything over `SLOW_QUERY_MS` is logged (seen during benchmarking: `"msg":"slow query","durationMs":6544` for the 180k-row bulk insert).
* **`/api/health`:** `SELECT 1` round trip, returns `{status, db, latencyMs}`; **503** with the standard error shape when the database is down.
* **`pg_stat_statements`:** preloaded by `docker-compose.yml`; `npm run db:stats` prints the top queries by total time (captured top entries: category counts for the home page, catalogue count, vendor stats; all served from cache on repeat visits).

### 6.6 Front-end: bundle and Lighthouse

**Bundle analysis.** `npm run bundle:size` (`scripts/bundle-size.ts`) loads each page from a production server, collects every `<script src>` the HTML references, and sums the gzip size of those chunks (true first-load JS). It also names which of our Client Components each page-specific chunk contains. `npm run analyze` (`next analyze`, the Turbopack replacement for `@next/bundle-analyzer`, which only works with webpack) gives the interactive treemap.
Raw numbers: `docs/evidence/bundle-before.json`, `bundle-after.json`.

The bundle every page shares is 177.4 KB gzip (React, the Next.js router and our small global islands: nav, search box). The **largest page-specific Client Component chunk** was the vendor product form:

| Chunk | Before | After |
|---|---|---|
| `ProductForm` chunk | **31.5 KB** gzip (contained all of Zod) | **6.7 KB** gzip |
| `/vendor/products/new` first-load JS | 218.5 KB gzip | **187.8 KB** gzip (−30.7 KB, −14%) |
| Every other page (`/`, `/products`, `/products/[id]`, `/vendors`, `/help`, `/login`) | 177.5 to 189.3 KB | unchanged (±0.1 KB) |

*Cause:* `ProductForm` (`'use client'`) imported one array, `CONDITIONS`, from `lib/validation.ts`. That module builds Zod schemas at import time, so the whole Zod library was shipped to the browser to render four `<option>` tags.
*Fix:* the plain constants moved to `lib/constants.ts` (no imports); `validation.ts` re-exports them for server code. Server-side validation is unchanged (it still runs in the Server Action).

*Measured and rejected: `next/dynamic`.* We also lazy-loaded the header search-suggestion list with `next/dynamic` (it renders only after typing). Measured result: the shared bundle grew from 177.5 to 178.4 KB gzip, because the lazy-loading wrapper is larger than the tiny list it defers (`docs/evidence/bundle-experiment-dynamic-search.json`). The Next.js guide says the same: lazy-load code that is large or rarely needed, import small components normally. We reverted it. Our remaining Client Components are all small (the largest page chunk is now 11.9 KB, the product page: SWR + stock badge + reserve/wishlist/review forms, all visible or likely used on load), so there is no further `next/dynamic` candidate that would pay for its extra request.

Other measures: heavy dependencies never reach the client (`grep` over `.next/static` finds none of `drizzle-orm`, `bcryptjs`, `pg`, `zod`, `SESSION_SECRET`, `REVALIDATE_SECRET` or the database URL); `next/image` with `sizes`, `priority` only on above-the-fold images, AVIF/WebP, explicit width/height; `geist` via `next/font` (self-hosted).

**Lighthouse** 13.9.1, **mobile** profile (default emulation, slow-4G throttling), against the production deployment `https://campusmart-chi.vercel.app`, 3 runs per page, **median** shown. Raw reports: `docs/evidence/lighthouse/` (open in https://googlechrome.github.io/lighthouse/viewer/), summary `docs/evidence/lighthouse-mobile.json`.

| Page | Performance (≥85) | SEO (≥95) | Accessibility (≥90) | LCP (<2.5 s) | CLS (<0.1) |
|---|---|---|---|---|---|
| `/` | **97** | **100** | **100** | 2.2 s | 0 |
| `/products/227` | **99** | **100** | **100** | 1.1 s | 0 |
| `/products` before | 100 | 100 | 98 | 1.4 s | 0 |
| `/products` after | **100** | **100** | **100** | 1.4 s | 0 |

All targets were met on the first run. The one finding was on the catalogue: *heading-order* (product cards use `<h3>` directly under the page `<h1>`). Fix: a visually hidden `<h2>Search results</h2>` above the grid, so screen-reader users get a correct h1 → h2 → h3 outline. Accessibility 98 → 100.

Design choices behind these numbers: static shells served from the CDN cache (`x-vercel-cache: HIT`), skeletons that match final dimensions (CLS 0), no client fetch for the main content, semantic landmarks, labelled controls, visible focus ring, skip link, `lang` on `<html>`, canonical URLs, Open Graph, JSON-LD.

### 6.7 Deployment (M4.3)

**Public URL: https://campusmart-chi.vercel.app** (Vercel, region `iad1`). Source: https://github.com/Maheen-Baloch/campusmart (private).

| Piece | Production choice |
|---|---|
| Hosting | Vercel (Next.js 16 build, Fluid compute functions, CDN for prerendered shells) |
| Database | Neon PostgreSQL 16, `iad1` (same region as the functions), created through the Vercel Marketplace. Migrated and seeded with the same data as local (500 users, 50 vendors, 2,000 products, 5,000 orders). |
| Pooling | `DATABASE_URL` is Neon's **`-pooler`** (PgBouncer) host; `DB_POOL_MAX=3` per function instance. Migrations/seed ran over the direct (unpooled) URL. |
| Uploads | Vercel Blob (public store). Functions have no persistent disk, so `lib/upload.ts` writes to Blob when `BLOB_READ_WRITE_TOKEN` is set; the Blob host is in `images.remotePatterns`. |

**Production environment variables** (names only, values are secret):

| Variable | Set by | Notes |
|---|---|---|
| `DATABASE_URL` | Neon integration | pooled connection string |
| `DATABASE_URL_UNPOOLED` (+ `PG*`, `POSTGRES_*`) | Neon integration | direct string, used only for migrations from a dev machine |
| `BLOB_READ_WRITE_TOKEN` | Blob store | uploads |
| `SESSION_SECRET` | us (sensitive) | 48 random bytes, different from development |
| `REVALIDATE_SECRET` | us (sensitive) | header secret for `POST /api/revalidate` |
| `NEXT_PUBLIC_SITE_URL` | us | `https://campusmart-chi.vercel.app` (also turns on the cookie `Secure` flag) |
| `DB_POOL_MAX` | us | `3` |
| `SLOW_QUERY_MS` | us | `200` |
| `LOG_LEVEL` | us | `info` |

**ISR and on-demand revalidation verified in production** (`docs/evidence/production-cache-checks.txt`, `docs/evidence/flows-production.txt`):

* Prerendered pages are served from the Vercel cache (`x-vercel-cache: HIT`, ~0.33 s TTFB). After the 60 s window, `/` and `/categories/books` answered `STALE` (served instantly, regenerated in the background) and then `HIT`: time-based ISR works.
* `GET /api/products/[id]/stock` returns `cache-control: no-store` and `x-vercel-cache: MISS` on every call (the CSR badge is always live).
* `POST /api/revalidate`: no secret → 401, wrong secret → 403, bad body → 400, valid → 200 `{"revalidated":true,"tag":"product:227"}`.
* `npm run flows` against production (41 checks, all pass): a vendor's **"Publish now"** edit is visible on the public page **immediately** (`updateTag`); a plain **"Save"** appears within the revalidation window (`revalidateTag(…, "max")`); a new product is searchable at once; image upload to Blob; two buyers racing for the last unit over HTTP → exactly one wins; another buyer's order → 404; review and moderation flows; suspension hides a store immediately.
* Redirects/rewrite: `/shop/227` → 308 `/products/227`; `/old-help/orders/refunds` → 308 `/help/orders/refunds`; `/s/campus-electronics` → 200 (rewrite, URL unchanged); `/account` without a session → 307 `/login?next=%2Faccount`.

## 7. Security measures

| Area | Measure | Where |
|---|---|---|
| Passwords | bcrypt (cost 10), min 8 chars with letter+number; constant-time-ish login (dummy hash for unknown emails, one generic message) | `lib/password.ts`, `actions/auth.ts` |
| Sessions | Signed JWT (HS256) in an **HTTP-only, SameSite=Lax** cookie, 7 days; `Secure` automatically when `NEXT_PUBLIC_SITE_URL` is `https://` | `lib/session.ts` |
| Protection level 1 | `proxy.ts`: no cookie → `/login?next=<path>`; wrong role → 404; ownership probe for `/account/orders/:id` and `/vendor/products/:id/edit` so another user's resource is a real **404** | `proxy.ts` |
| Protection level 2 | Every page/action/handler calls `requireUser/requireRole/requireVendor` (re-reads the user from the DB). Ownership is inside the SQL (`WHERE id=$1 AND buyer_id=$2`, `vendor_id`, order-contains-my-product) | `lib/dal.ts`, `db/queries/*`, `db/orders.ts`, `actions/*` |
| Open redirect | `safeRedirectPath` allows only single-slash relative paths; rejects `//`, `\`, schemes, control chars, encoded variants (15 unit tests) | `lib/safe-redirect.ts` |
| Injection | Parameterised SQL only (Drizzle + `sql` tag); `ILIKE` wildcards escaped; category/sort/limit whitelisted; cursors validated | `db/queries/catalogue.ts`, `lib/validation.ts` |
| CSRF | Mutations are Server Actions (built-in Origin check, POST only); the only mutating route handler, `/api/revalidate`, needs a secret header (timing-safe compare) | `api/revalidate/route.ts` |
| Validation | Zod on the server for every action/handler input; the same messages drive the forms | `lib/validation.ts` |
| Uploads | Magic-byte sniffing (not the filename or MIME header), 2 MB each, ≤ 5 per product, random UUID names, strict name regex on the serving route (no traversal), `nosniff` | `lib/upload.ts`, `files/[name]/route.ts` |
| Rate limiting | 5 failed logins / 15 min per IP+email (in-memory) | `lib/rate-limit.ts` |
| Secrets | Server-only modules import `server-only`; verified absent from client bundles | see 6.6 |
| Headers | `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS in production, `poweredByHeader: false` | `next.config.ts` |
| Data integrity | `CHECK` constraints; atomic reservation; row lock on order status changes; cancel restocks in the same transaction | `db/orders.ts` |

### Reservation concurrency (M3.4)

`reserveProduct` runs **one transaction** whose first statement is `UPDATE products SET stock = stock - $q … WHERE id=$id AND stock >= $q AND status='published' AND vendor approved RETURNING …`.
The UPDATE takes a row lock; the second racing buyer waits, re-evaluates `stock >= q` against the committed value, matches 0 rows and gets a clear message. No read-then-write window exists.
Evidence (all automated): Vitest 40 buyers/1 unit → exactly 1 order; 40 buyers/7 units → exactly 7; mixed quantities never go below 0 (`reservations.integration.test.ts`);
`npm run test:concurrency` (50 buyers/1 unit: 1 success, 49 rejected, stock 0, 1 order; 60 buyers/5 units: 5/55); and two real HTTP form posts racing over the running server in `npm run flows`.

## 8. Known limitations

* The login rate limiter is **in-memory**: per instance, reset on restart. For multiple instances use Redis/Upstash (stretch goal).
* Uploads default to **local disk**. On serverless hosting use object storage (instructions in README section 6).
* A `notFound()` thrown *inside* a streamed page cannot change the HTTP status after the shell is sent, so unknown product/category/vendor/help URLs show the not-found UI (with `noindex`) but status 200 for non-pre-built ids.
  Private resources (another user's order, another vendor's product) are the exception: `proxy.ts` returns a true 404.
* `/products` caches at the data layer instead of caching the whole page (section 3 note).
* JSON-LD omits `availability` on purpose: stock is live (CSR), and the cached shell must not advertise stale stock.
* Orders hold one product each (a reservation is a single-item "order"); there is no cart or payment, as the lab scopes reservation only.
* Seeded stock does not reflect seeded orders (orders are history only).
* Lighthouse runs are lab measurements from one machine; field data (CrUX / Vercel Speed Insights) will vary with real devices and networks.
* Images that vendors remove from a product are deleted from the database but not from Blob storage (orphaned files are harmless but take space).
* The Playwright suite (`tests/e2e`) was written but could **not be executed in the authoring sandbox** (no browser available). Run `npm run test:e2e` once on your machine; the HTTP-level `smoke` and `flows` scripts cover the same journeys and were run against the production build.

## 9. Pages Router comparison (short, as the lab allows)

The Pages Router fetches data per page with `getStaticProps/getServerSideProps`, layouts are manual (`_app`), and every page is hydrated entirely on the client.
The App Router lets us keep most of CampusMart as Server Components (no JS shipped for cards, lists, dashboards), mix static and dynamic content *inside one page* (static product shell + streamed reviews + client stock badge),
colocate loading/error/not-found per segment, and call the database directly from components and Server Actions without a separate API layer.

## 10. Individual contribution statement

**TODO (team):** one short paragraph per member (what they built, which files/commits, what they can explain in the viva). The lab adjusts individual marks by commit history, so make sure every member's commits are visible in Git.

## 11. AI-use declaration (required by lab section 13)

**TODO (team): edit to be accurate for your team.** Suggested wording:

> An AI assistant (Claude) was used to complete the project from the team's Milestone 1 skeleton. It generated, among others: the PostgreSQL schema and migrations, the seed script, the cached data layer, the query layer
> (keyset pagination, N+1-free queries), the reservation transaction, authentication and the proxy/DAL, all Server Actions and Route Handlers, the vendor/admin/account pages, the test suites and benchmark scripts, and the first draft of this report.
> The team reviewed the code, ran the build, tests and scripts, and can explain every part in the viva.
> The team's own work: the Milestone 1 layout and navigation, the visual design (CSS) and page copy, … *(add yours)*.

**Viva preparation:** for each file under `src/lib`, `src/db`, `src/actions` and `src/proxy.ts`, be ready to explain: what it does, what would break without it, and one attack or failure it prevents.
Questions to practise: *Why is `stock >= qty` in the WHERE clause and not an `if` in JavaScript? Why `updateTag` in one place and `revalidateTag(…, "max")` in another? Why does the account layout wrap the page in `<Suspense>`? What does `proxy.ts` do that the DAL does not, and vice versa? Why is a template used instead of a layout? Why keyset and not OFFSET?*

## 12. Demo-video checklist (5 to 8 minutes)

1. Home → search → filters → product page (stock badge, reviews streaming) → anonymous Reserve → login → back → reserve → order page.
2. Vendor: create a product with an image, edit price with "Save" then "Publish now" and show the public page updating (cache invalidation).
3. Admin: approve a pending vendor; suspend one and show their products disappear.
4. Terminal: `npm run test:concurrency` (50 buyers, 1 unit) and `npm run build` output.
5. Open `/account/orders/<someone else's id>` → 404; open `/admin` as a buyer → 404.
