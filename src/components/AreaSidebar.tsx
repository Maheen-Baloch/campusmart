"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Persistent sidebar for account/vendor/admin areas, with the active link highlighted. */
export default function AreaSidebar({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  const pathname = usePathname();
  return (
    <aside className="account-sidebar">
      <h2>{title}</h2>
      <nav aria-label={title} className="sidebar-nav">
        {links.map((l) => {
          const active = pathname === l.href || (l.href.split("/").length > 2 && pathname.startsWith(l.href));
          return (
            <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined} className={active ? "active" : ""}>
              {l.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
