import Image from "next/image";
import Link from "next/link";
import ProductCard from "@/components/ProductCard";
import { getHomeData } from "@/db/cached";

/**
 * Home: ISR. The data comes from a `use cache` function (60 s revalidate, tags: home/products/categories),
 * so the page is part of the static shell and refreshes in the background / on demand.
 */
export default async function Home() {
  const { featured, categories } = await getHomeData();
  return (
    <div className="home">
      <section className="hero">
        <div>
          <h1>Everything You Need, All in One Campus Marketplace.</h1>
          <p>Buy and sell products easily within your university community.</p>
          <Link href="/products" className="primary-btn">Explore Products</Link>
        </div>
      </section>

      <section className="section" aria-labelledby="cats">
        <h2 id="cats">Shop by Category</h2>
        <div className="category-grid">
          {categories.map((c) => (
            <Link href={`/categories/${c.path}`} key={c.id} className="category-card">
              <Image src={`/categories/${c.slug}.webp`} alt="" width={300} height={225} sizes="(max-width: 768px) 100vw, 33vw" className="category-image" />
              {c.name}
              <span className="muted"> · {c.productCount} items</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="featured">
        <h2 id="featured">Featured Products</h2>
        <div className="product-grid">
          {featured.map((p, i) => (
            <ProductCard key={p.id} product={p} priority={i < 3} />
          ))}
        </div>
      </section>

      <section className="vendor-section">
        <h2>Are You a Campus Seller?</h2>
        <p>Join CampusMart and showcase your products to students.</p>
        <Link href="/register" className="primary-btn">Become a Seller</Link>
      </section>
    </div>
  );
}
