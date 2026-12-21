import Link from "next/link";

export default function ProductNotFound() {
  return (
    <div className="not-found-container">
      <h1>Product not found</h1>
      <p>This product doesn&apos;t exist or is no longer for sale.</p>
      <Link href="/products" className="primary-btn">Browse all products</Link>
    </div>
  );
}
