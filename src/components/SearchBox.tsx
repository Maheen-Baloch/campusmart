"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { formatPrice } from "@/lib/money";

type Suggestion = { id: number; title: string; priceCents: number };

/**
 * Header search. Debounced (400 ms). While typing it:
 *  1. fetches a few suggestions from GET /api/products (CSR), and
 *  2. syncs ?q= into the /products URL with router.replace so typing does not spam history.
 * It never navigates on first render, only when the user has actually typed something.
 */
export default function SearchBox() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get("q") ?? "";
  const [query, setQuery] = useState(urlQuery);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const typed = useRef(false);
  const listId = useId();

  // Keep the box in sync when the URL changes elsewhere (e.g. "clear filters").
  useEffect(() => {
    if (!typed.current) setQuery(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    if (!typed.current) return;
    const timer = setTimeout(async () => {
      const q = query.trim();
      if (q === urlQuery) return;
      const params = new URLSearchParams(pathname === "/products" ? searchParams.toString() : "");
      if (q) params.set("q", q);
      else params.delete("q");
      params.delete("cursor");
      params.delete("dir");
      params.delete("page");
      const url = `/products${params.size ? `?${params}` : ""}`;
      if (pathname === "/products") router.replace(url, { scroll: false });
      else router.push(url);
    }, 400);
    return () => clearTimeout(timer);
  }, [query, urlQuery, pathname, router, searchParams]);

  useEffect(() => {
    const q = query.trim();
    if (!typed.current || q.length < 2) {
      setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/products?q=${encodeURIComponent(q)}&limit=5`, { signal: controller.signal });
        if (!res.ok) return;
        const json = (await res.json()) as { items: Suggestion[] };
        setSuggestions(json.items);
      } catch {
        /* aborted or offline: suggestions are optional */
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return (
    <div className="search-wrap" role="search">
      <input
        type="search"
        placeholder="Search products…"
        value={query}
        onChange={(e) => {
          typed.current = true;
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        className="search-box"
        aria-label="Search products"
        role="combobox"
        aria-controls={listId}
        aria-autocomplete="list"
        aria-expanded={open && suggestions.length > 0}
        autoComplete="off"
      />
      {open && suggestions.length > 0 ? (
        <ul id={listId} className="suggestions">
          {suggestions.map((s) => (
            <li key={s.id}>
              <Link href={`/products/${s.id}`} onClick={() => setOpen(false)}>
                <span>{s.title}</span> <span className="muted">{formatPrice(s.priceCents)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
