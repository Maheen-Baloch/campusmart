"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { name: "Home", href: "/" },
  { name: "Products", href: "/products" },
  { name: "Categories", href: "/categories/electronics" },
  { name: "Vendors", href: "/vendors" },
  { name: "Help", href: "/help" },
];

export default function ActiveNavigation() {
  const pathname = usePathname();

  return (
    <nav className="active-navigation">
      {links.map((link) => {
        const active =
          link.href === "/"
            ? pathname === "/"
            : pathname.startsWith(link.href);

        return (
          <Link
            key={link.href}
            href={link.href}
            className={active ? "active-link" : ""}
            aria-current={active ? "page" : undefined}
          >
            {link.name}
          </Link>
        );
      })}
    </nav>
  );
}