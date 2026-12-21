import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import Breadcrumbs from "@/components/Breadcrumbs";
import Rating from "@/components/Rating";
import StockBadge from "@/components/StockBadge";
import { getProduct } from "@/db/cached";
import { queryPopularProductIds } from "@/db/queries/catalogue";
import { formatPrice } from "@/lib/money";
import ProductActions, { ProductActionsSkeleton } from "./_components/ProductActions";
import Reviews, { ReviewsSkeleton } from "./_components/Reviews";

type Props = { params: Promise<{ id: string }> };

function parseId(raw: string): number | null {
  return /^\d{1,9}$/.test(raw) && Number(raw) > 0 ? Number(raw) : null;
}

/** ISR: the 50 most-reviewed products are pre-built; every other product is built on first visit and then cached. */
export async function generateStaticParams() {
  const ids = await queryPopularProductIds(50);
  return ids.map((id) => ({ id: String(id) }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = parseId((await params).id);
  const product = id ? await getProduct(id) : null;
  if (!product) return { title: "Product not found" };
  const description = (product.description || `${product.title} on CampusMart`).slice(0, 155);
  const image = product.images[0];
  return {
    title: product.title,
    description,
    alternates: { canonical: `/products/${product.id}` },
    openGraph: { title: product.title, description, type: "website", url: `/products/${product.id}`, images: image ? [{ url: image, alt: product.title }] : undefined },
    twitter: { card: "summary_large_image", title: product.title, description },
  };
}

export default function ProductPage(props: Props) {
  return (
    <Suspense fallback={<div className="details-page"><div className="skeleton" style={{ height: 420 }} /></div>}>
      <ProductDetails {...props} />
    </Suspense>
  );
}

async function ProductDetails({ params }: Props) {
  const id = parseId((await params).id);
  if (!id) notFound();
  const product = await getProduct(id);
  if (!product) notFound();

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    description: product.description || product.title,
    image: product.images.map((u) => new URL(u, siteUrl).toString()),
    category: product.categoryName,
    url: `${siteUrl}/products/${product.id}`,
    brand: { "@type": "Brand", name: product.vendorName },
    offers: { "@type": "Offer", price: (product.priceCents / 100).toFixed(2), priceCurrency: "PKR", url: `${siteUrl}/products/${product.id}`, seller: { "@type": "Organization", name: product.vendorName } },
    ...(product.reviewCount > 0 && product.avgRating ? { aggregateRating: { "@type": "AggregateRating", ratingValue: product.avgRating, reviewCount: product.reviewCount } } : {}),
  };
  const crumbs = product.categoryPath.split("/").map((_, i, parts) => ({ label: parts[i].replace(/-/g, " "), href: `/categories/${parts.slice(0, i + 1).join("/")}` }));

  return (
    <div className="details-page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Breadcrumbs items={[{ label: "Products", href: "/products" }, ...crumbs.map((c) => ({ ...c, label: c.label.replace(/\b\w/g, (m) => m.toUpperCase()) })), { label: product.title }]} />
      <div className="details-container">
        <div className="gallery">
          {product.images.length ? (
            product.images.map((src, i) => (
              <Image key={src + i} src={src} alt={`${product.title} – image ${i + 1}`} width={640} height={480} sizes="(max-width: 768px) 100vw, 50vw" priority={i === 0} className="details-image" />
            ))
          ) : (
            <Image src="/products/placeholder.webp" alt="No image" width={640} height={480} className="details-image" />
          )}
        </div>
        <div className="details-info">
          <p className="details-category">
            <Link href={`/categories/${product.categoryPath}`}>{product.categoryName}</Link>
          </p>
          <h1>{product.title}</h1>
          <Rating value={product.avgRating} count={product.reviewCount} />
          <h2>{formatPrice(product.priceCents)}</h2>
          <StockBadge productId={product.id} />
          <p>{product.description}</p>
          <p><strong>Seller:</strong> <Link href={`/vendors/${product.vendorSlug}`}>{product.vendorName}</Link></p>
          <p><strong>Condition:</strong> {product.condition}</p>
          <Suspense fallback={<ProductActionsSkeleton />}>
            <ProductActions productId={product.id} />
          </Suspense>
          <Link href="/products">← Back to Products</Link>
        </div>
      </div>
      <section className="reviews" aria-labelledby="reviews-h">
        <h2 id="reviews-h">Reviews</h2>
        <Suspense fallback={<ReviewsSkeleton />}>
          <Reviews productId={product.id} />
        </Suspense>
      </section>
    </div>
  );
}
