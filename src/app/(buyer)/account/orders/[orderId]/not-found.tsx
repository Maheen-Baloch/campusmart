import Link from "next/link";

export default function OrderNotFound() {
  return (
    <div>
      <h1>Order not found</h1>
      <p>We couldn&apos;t find that order in your account.</p>
      <Link href="/account/orders">← Back to Orders</Link>
    </div>
  );
}
