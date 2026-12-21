import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/dal";
import { logoutAction } from "@/actions/auth";

async function Who() {
  const user = await getCurrentUser();
  return (
    <div className="header-actions">
      {user ? <span className="muted">{user.name}</span> : null}
      <form action={logoutAction}>
        <button type="submit" className="link-btn">Log out</button>
      </form>
    </div>
  );
}

/** Compact top bar for the vendor and admin areas. */
export default function AreaHeader({ label }: { label: string }) {
  return (
    <header className="header">
      <Link href="/" className="logo">CampusMart <span className="muted area-label">{label}</span></Link>
      <Link href="/products">← Back to shop</Link>
      <Suspense fallback={<div className="header-actions" />}>
        <Who />
      </Suspense>
    </header>
  );
}
