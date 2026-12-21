import Link from "next/link";

export default function VendorNotFound() {
  return (
    <div className="not-found-container">
      <h1>Store not found</h1>
      <p>This vendor doesn&apos;t exist or is not currently active.</p>
      <Link href="/vendors" className="primary-btn">See all vendors</Link>
    </div>
  );
}
