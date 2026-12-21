import Link from "next/link";
import { getSessionClaims } from "@/lib/dal";
import { logoutAction } from "@/actions/auth";

/** Reads the session cookie, so it is request-time dynamic: always rendered inside <Suspense>. */
export default async function AuthLinks() {
  const claims = await getSessionClaims();
  if (!claims) {
    return (
      <div className="header-actions">
        <Link href="/login">Login</Link>
        <Link href="/register" className="register-btn">Sign Up</Link>
      </div>
    );
  }
  const home = claims.role === "vendor" ? "/vendor/dashboard" : claims.role === "admin" ? "/admin" : "/account";
  return (
    <div className="header-actions">
      <Link href={home}>{claims.role === "buyer" ? "My Account" : claims.role === "vendor" ? "Vendor Dashboard" : "Admin"}</Link>
      <form action={logoutAction}>
        <button type="submit" className="link-btn">Log out</button>
      </form>
    </div>
  );
}

export function AuthLinksFallback() {
  return <div className="header-actions" aria-hidden><span className="skeleton skeleton-line" style={{ width: 120, margin: 0 }} /></div>;
}
