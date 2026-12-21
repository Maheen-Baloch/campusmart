import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import FilterPanel from "@/components/FilterPanel";
import Pagination from "@/components/Pagination";
import ProductCard from "@/components/ProductCard";
import { ProductGridSkeleton } from "@/components/Skeletons";
import { getCatalogue, getCategoryOptions } from "@/db/cached";
import { parseCatalogueParams } from "@/lib/validation";

export const metadata: Metadata = {
  title: "Explore Products",
  description: "Search and filter everything students are selling on campus.",
  alternates: { canonical: "/products" },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * Catalogue = ISR + on-demand revalidation, at the DATA level.
 * Reading `searchParams` is request-time by definition, so the page shell (heading, filters
 * skeleton) is static and the results stream in. The expensive part - the database query - is a
 * `use cache` function keyed by the normalised filters, tagged `products`, so it is served from
 * cache, refreshed every 60 s, and expired immediately by revalidateTag/updateTag.
 */
export default function ProductsPage({ searchParams }: Props) {
  return (
    <div className="products-page">
      <section className="products-heading">
        <h1>Explore Products</h1>
        <p>Discover products available in your campus marketplace.</p>
      </section>
      <section className="section catalogue-layout">
        <Suspense fallback={<div className="skeleton filters-skeleton" />}>
          <Filters />
        </Suspense>
        <div>
          <Suspense fallback={<ProductGridSkeleton count={6} />}>
            <Results searchParams={searchParams} />
          </Suspense>
        </div>
      </section>
    </div>
  );
}

async function Filters() {
  const cats = await getCategoryOptions();
  return <FilterPanel categories={cats.map((c) => ({ path: c.path, name: c.name, depth: c.depth }))} />;
}

async function Results({ searchParams }: Props) {
  const params = parseCatalogueParams(await searchParams);
  const result = await getCatalogue(params);

  const base = new URLSearchParams();
  if (params.q) base.set("q", params.q);
  if (params.category) base.set("category", params.category);
  if (params.minCents !== null) base.set("min", String(params.minCents / 100));
  if (params.maxCents !== null) base.set("max", String(params.maxCents / 100));
  if (params.sort !== "newest") base.set("sort", params.sort);

  return (
    <>
      <p className="muted" role="status" aria-live="polite">
        {result.total} product{result.total === 1 ? "" : "s"}
        {params.q ? ` matching “${params.q}”` : ""}
      </p>
      {result.items.length === 0 ? (
        <div className="empty-state">
          <h2>No products found</h2>
          <p>Try a different search term or clear some filters.</p>
          <Link href="/products" className="primary-btn">Clear all filters</Link>
        </div>
      ) : (
        <>
        {/* Cards use <h3>; this keeps the heading outline h1 -> h2 -> h3 for screen readers (Lighthouse heading-order). */}
        <h2 className="sr-only">Search results</h2>
        <div className="product-grid">
          {result.items.map((p, i) => (
            <ProductCard key={p.id} product={p} priority={i < 3} />
          ))}
        </div>
        </>
      )}
      <Pagination
        base={base}
        page={params.page}
        hasNext={result.hasNext}
        hasPrev={result.hasPrev}
        nextCursor={result.nextCursor}
        prevCursor={result.prevCursor}
      />
    </>
  );
}
