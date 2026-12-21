"use client";

import useSWR from "swr";

type Stock = { id: number; stock: number; available: boolean };
const fetcher = async (url: string): Promise<Stock> => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("stock request failed");
  return res.json();
};

/**
 * Live stock (CSR). The rest of the product page is statically cached, so stock - which changes
 * with every reservation - is fetched in the browser and polled every 10 s via SWR.
 */
export default function StockBadge({ productId }: { productId: number }) {
  const { data, error, isLoading } = useSWR(`/api/products/${productId}/stock`, fetcher, {
    refreshInterval: 10_000,
    revalidateOnFocus: true,
  });
  if (isLoading) return <span className="badge badge-muted" aria-live="polite">Checking stock…</span>;
  if (error || !data) return <span className="badge badge-muted">Stock unavailable</span>;
  if (data.stock === 0) return <span className="badge badge-out" aria-live="polite">Out of stock</span>;
  if (data.stock <= 3) return <span className="badge badge-low" aria-live="polite">Only {data.stock} left</span>;
  return <span className="badge badge-ok" aria-live="polite">In stock ({data.stock})</span>;
}
