import Link from "next/link";

export default function Footer() {
  return (
    <footer className="footer">
      <h2>CampusMart</h2>
      <p>Your Campus, Your Marketplace.</p>
      <p>
        <Link href="/help">Help Centre</Link> · <Link href="/vendors">Vendors</Link> · <Link href="/register">Become a seller</Link>
      </p>
      <p>© 2026 CampusMart. All rights reserved.</p>
    </footer>
  );
}
