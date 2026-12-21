"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

type Option = { path: string; name: string; depth: number };

/** Catalogue filters. Submitting rewrites the URL (the single source of truth); no cursor is kept. */
export default function FilterPanel({ categories }: { categories: Option[] }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [open, setOpen] = useState(false);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const params = new URLSearchParams();
    const q = sp.get("q");
    if (q) params.set("q", q);
    for (const key of ["category", "min", "max", "sort"] as const) {
      const v = String(data.get(key) ?? "").trim();
      if (v && !(key === "sort" && v === "newest")) params.set(key, v);
    }
    router.push(`/products${params.size ? `?${params}` : ""}`);
    setOpen(false);
  }

  return (
    <div className="filters">
      <button type="button" className="filters-toggle" aria-expanded={open} aria-controls="filter-form" onClick={() => setOpen(!open)}>
        {open ? "Hide filters" : "Filters & sort"}
      </button>
      <form id="filter-form" onSubmit={onSubmit} className={open ? "filter-form open" : "filter-form"} key={sp.toString()}>
        <label>
          Category
          <select name="category" defaultValue={sp.get("category") ?? ""}>
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.path} value={c.path}>
                {"— ".repeat(c.depth)}
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Min price (Rs.)
          <input name="min" type="number" min={0} inputMode="numeric" defaultValue={sp.get("min") ?? ""} />
        </label>
        <label>
          Max price (Rs.)
          <input name="max" type="number" min={0} inputMode="numeric" defaultValue={sp.get("max") ?? ""} />
        </label>
        <label>
          Sort by
          <select name="sort" defaultValue={sp.get("sort") ?? "newest"}>
            <option value="newest">Newest</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
          </select>
        </label>
        <button type="submit" className="primary-btn">Apply</button>
        <button type="button" className="link-btn" onClick={() => router.push(sp.get("q") ? `/products?q=${encodeURIComponent(sp.get("q")!)}` : "/products")}>
          Clear filters
        </button>
      </form>
    </div>
  );
}
