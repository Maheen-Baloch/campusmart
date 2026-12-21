import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import Breadcrumbs from "@/components/Breadcrumbs";
import ProductCard from "@/components/ProductCard";
import { Spinner } from "@/components/Skeletons";
import { getCategoryData } from "@/db/cached";
import { queryTopCategoryPaths } from "@/db/queries/catalogue";

type Props = { params: Promise<{ path: string[] }> };

/** ISR: top-level categories pre-built; nested categories (books/engineering/mechanics) built on first visit. */
export async function generateStaticParams() {
  return (await queryTopCategoryPaths()).map((p) => ({ path: [p] }));
}

function toPath(segments: string[]): string | null {
  const path = segments.join("/").toLowerCase();
  return /^[a-z0-9-]+(\/[a-z0-9-]+){0,3}$/.test(path) ? path : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const path = toPath((await params).path);
  const data = path ? await getCategoryData(path) : null;
  if (!data) return { title: "Category not found" };
  return { title: data.category.name, description: `Shop ${data.category.name} from campus vendors.`, alternates: { canonical: `/categories/${data.category.path}` } };
}

async function CategoryContent({ params }: Props) {
  const path = toPath((await params).path);
  const data = path ? await getCategoryData(path) : null;
  if (!data) notFound();
  return (
    <div className="section">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, ...data.breadcrumbs.map((b, i, a) => ({ label: b.name, href: i < a.length - 1 ? `/categories/${b.path}` : undefined }))]} />
      <h1 className="category-title">{data.category.name}</h1>
      {data.children.length ? (
        <ul className="chip-row" aria-label="Subcategories">
          {data.children.map((c) => (
            <li key={c.id}><Link href={`/categories/${c.path}`} className="chip">{c.name} <span className="muted">({c.productCount})</span></Link></li>
          ))}
        </ul>
      ) : null}
      {data.products.length === 0 ? (
        <p className="muted">No products in this category yet.</p>
      ) : (
        <div className="product-grid">
          {data.products.map((p) => <ProductCard key={p.id} product={p} />)}
        </div>
      )}
      {data.total > data.products.length ? (
        <p><Link href={`/products?category=${data.category.path}`} className="primary-btn">View all {data.total} products</Link></p>
      ) : null}
    </div>
  );
}

export default function CategoryPage(props: Props) {
  return (
    <Suspense fallback={<div className="section"><Spinner label="Loading category" /></div>}>
      <CategoryContent {...props} />
    </Suspense>
  );
}
