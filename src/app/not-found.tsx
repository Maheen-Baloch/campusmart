import Link from "next/link";
import SiteShell from "@/components/SiteShell";

export default function NotFound() {
  return (
    <SiteShell>
      <div className="not-found-container">
        <h1>404 – Page not found</h1>
        <p>Sorry, the page you are looking for does not exist.</p>
        <Link href="/" className="primary-btn">Return to homepage</Link>
      </div>
    </SiteShell>
  );
}
