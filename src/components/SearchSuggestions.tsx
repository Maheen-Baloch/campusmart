"use client";

import Link from "next/link";
import { formatPrice } from "@/lib/money";

export type Suggestion = { id: number; title: string; priceCents: number };

/**
 * The suggestion list under the header search box (shown after the visitor types two or more
 * characters).
 */
export default function SearchSuggestions({
  id,
  items,
  onPick,
}: {
  id: string;
  items: Suggestion[];
  onPick: () => void;
}) {
  return (
    <ul id={id} className="suggestions">
      {items.map((s) => (
        <li key={s.id}>
          <Link href={`/products/${s.id}`} onClick={onPick}>
            <span>{s.title}</span> <span className="muted">{formatPrice(s.priceCents)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
