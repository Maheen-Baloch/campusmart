export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div className="skeleton-block" role="status" aria-live="polite">
      <span className="sr-only">{label}…</span>
      <div className="skeleton skeleton-line" style={{ width: "40%" }} />
      <div className="skeleton skeleton-line" />
      <div className="skeleton skeleton-line" style={{ width: "70%" }} />
    </div>
  );
}

export function ProductGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="product-grid" role="status" aria-label="Loading products">
      {Array.from({ length: count }, (_, i) => (
        <div className="product-card" key={i} aria-hidden>
          <div className="skeleton skeleton-img" />
          <div className="skeleton skeleton-line" style={{ width: "70%" }} />
          <div className="skeleton skeleton-line" style={{ width: "40%" }} />
        </div>
      ))}
    </div>
  );
}

export function AreaSkeleton() {
  return (
    <div role="status" aria-label="Loading">
      <div className="skeleton skeleton-line" style={{ width: "30%", height: 32 }} />
      <div className="account-list">
        {[0, 1, 2].map((i) => (
          <div key={i} className="account-item">
            <div className="skeleton skeleton-line" style={{ width: "50%" }} />
            <div className="skeleton skeleton-line" />
          </div>
        ))}
      </div>
    </div>
  );
}
