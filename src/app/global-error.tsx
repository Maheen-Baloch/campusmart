"use client";

export default function GlobalError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: 40, textAlign: "center" }}>
        <h1>Application error</h1>
        <p>Something went wrong in CampusMart.</p>
        <button onClick={() => retry()}>Try again</button>
      </body>
    </html>
  );
}
