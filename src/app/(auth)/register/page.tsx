import type { Metadata } from "next";
import { Suspense } from "react";
import RegisterForm from "@/components/RegisterForm";
import { safeRedirectPath } from "@/lib/safe-redirect";

export const metadata: Metadata = { title: "Create account", robots: { index: false } };

async function Form({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const raw = (await searchParams).next;
  // Validate on the server too: never echo an unsafe redirect target back into the page.
  const next = safeRedirectPath(Array.isArray(raw) ? raw[0] : raw, "/");
  return <RegisterForm next={next} />;
}

export default function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  return (
    <div className="auth-container">
      <div className="auth-box">
        <h1>Create Account</h1>
        <p>Join the CampusMart marketplace.</p>
        <Suspense fallback={<div className="skeleton" style={{ height: 220 }} />}>
          <Form searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
