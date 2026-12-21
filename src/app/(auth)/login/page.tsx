import type { Metadata } from "next";
import { Suspense } from "react";
import LoginForm from "@/components/LoginForm";
import { safeRedirectPath } from "@/lib/safe-redirect";

export const metadata: Metadata = { title: "Login", robots: { index: false } };

async function Form({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const raw = (await searchParams).next;
  // Validate on the server too: never echo an unsafe redirect target back into the page.
  const next = safeRedirectPath(Array.isArray(raw) ? raw[0] : raw, "/");
  return <LoginForm next={next} />;
}

export default function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  return (
    <div className="auth-container">
      <div className="auth-box">
        <h1>Welcome Back!</h1>
        <p>Login to your CampusMart account.</p>
        <Suspense fallback={<div className="skeleton" style={{ height: 220 }} />}>
          <Form searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
