import Link from "next/link";
import { Suspense } from "react";
import ActiveNavigation from "./ActiveNavigation";
import SearchBox from "./SearchBox";
import AuthLinks, { AuthLinksFallback } from "./AuthLinks";

export default function Header() {
  return (
    <header className="header">
      <Link href="/" className="logo">CampusMart</Link>
      <ActiveNavigation />
      <Suspense fallback={<input className="search-box" placeholder="Search products…" disabled aria-label="Search products" />}>
        <SearchBox />
      </Suspense>
      <Suspense fallback={<AuthLinksFallback />}>
        <AuthLinks />
      </Suspense>
    </header>
  );
}
