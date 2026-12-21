"use client";

import { useEffect } from "react";

/** Shared error-boundary UI. `retry` re-fetches and re-renders the failed segment (Next 16.3+). */
export default function ErrorView({
  error,
  retry,
  area = "this page",
}: {
  error: Error & { digest?: string };
  retry: () => void;
  area?: string;
}) {
  useEffect(() => {
    console.error(JSON.stringify({ level: "error", msg: "render error", area, digest: error.digest }));
  }, [error, area]);
  return (
    <div className="error-container" role="alert">
      <h1>Something went wrong</h1>
      <p>We couldn&apos;t load {area}. Please try again.</p>
      {error.digest ? <p className="muted">Reference: {error.digest}</p> : null}
      <button onClick={() => retry()}>Try again</button>
    </div>
  );
}
