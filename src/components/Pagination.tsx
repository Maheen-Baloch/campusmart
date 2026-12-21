import Link from "next/link";

/** Keyset pagination controls. `base` is the current query string WITHOUT cursor/dir/page. */
export default function Pagination({
  base,
  page,
  hasNext,
  hasPrev,
  nextCursor,
  prevCursor,
}: {
  base: URLSearchParams;
  page: number;
  hasNext: boolean;
  hasPrev: boolean;
  nextCursor: string | null;
  prevCursor: string | null;
}) {
  const href = (extra: Record<string, string>) => {
    const p = new URLSearchParams(base);
    for (const [k, v] of Object.entries(extra)) p.set(k, v);
    return `/products?${p.toString()}`;
  };
  return (
    <nav className="pagination" aria-label="Pagination">
      {hasPrev && prevCursor ? (
        <Link href={href({ cursor: prevCursor, dir: "prev", page: String(Math.max(1, page - 1)) })} rel="prev">
          ← Previous
        </Link>
      ) : (
        <span aria-disabled="true" className="disabled">← Previous</span>
      )}
      <span aria-current="page">Page {page}</span>
      {hasNext && nextCursor ? (
        <Link href={href({ cursor: nextCursor, dir: "next", page: String(page + 1) })} rel="next">
          Next →
        </Link>
      ) : (
        <span aria-disabled="true" className="disabled">Next →</span>
      )}
    </nav>
  );
}
