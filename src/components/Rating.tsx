export default function Rating({ value, count }: { value: number | null; count: number }) {
  if (!count || value === null) return <span className="muted">No reviews yet</span>;
  const rounded = Math.round(value);
  return (
    <span className="rating" aria-label={`Rated ${value.toFixed(1)} out of 5 from ${count} reviews`}>
      <span aria-hidden>{"★".repeat(rounded)}{"☆".repeat(5 - rounded)}</span> {value.toFixed(1)} <span className="muted">({count})</span>
    </span>
  );
}
