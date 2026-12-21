import Image from "next/image";
import Link from "next/link";
import Rating from "./Rating";
import { formatPrice } from "@/lib/money";
import type { ProductCard as Card } from "@/db/queries/catalogue";

export default function ProductCard({ product, priority = false }: { product: Card; priority?: boolean }) {
  return (
    <article className="product-card">
      <Link href={`/products/${product.id}`} className="card-image-link" aria-label={product.title}>
        <Image
          src={product.image ?? "/products/placeholder.webp"}
          alt={product.title}
          width={400}
          height={300}
          sizes="(max-width: 768px) 100vw, (max-width: 1100px) 50vw, 33vw"
          className="product-image"
          priority={priority}
        />
      </Link>
      <h3>
        <Link href={`/products/${product.id}`}>{product.title}</Link>
      </h3>
      <p className="muted">
        <Link href={`/categories/${product.categoryPath}`}>{product.categoryName}</Link> · <Link href={`/vendors/${product.vendorSlug}`}>{product.vendorName}</Link>
      </p>
      <Rating value={product.avgRating} count={product.reviewCount} />
      <strong>{formatPrice(product.priceCents)}</strong>
    </article>
  );
}
