import Link from "next/link";

export default function CategoryNotFound() {
  return (
    <div className="not-found-container">
      <h1>Category not found</h1>
      <p>We couldn&apos;t find that category.</p>
      <Link href="/products" className="primary-btn">Browse all products</Link>
    </div>
  );
}
