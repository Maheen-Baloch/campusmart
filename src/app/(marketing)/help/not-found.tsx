import Link from "next/link";

export default function HelpNotFound() {
  return (
    <div className="not-found-container">
      <h1>Help article not found</h1>
      <p>We couldn&apos;t find that article.</p>
      <Link href="/help">Browse the Help Centre</Link>
    </div>
  );
}
