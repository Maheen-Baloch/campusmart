import Link from "next/link";

export default function NotFound() {
  return (
    <div>
      <h1>Product not found</h1>
      <p>That product does not exist in your store.</p>
      <Link href="/vendor/products">← Back to My Products</Link>
    </div>
  );
}
