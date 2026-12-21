import Link from "next/link";
import ReserveForm from "@/components/ReserveForm";
import WishlistButton from "@/components/WishlistButton";
import { queryIsWishlisted } from "@/db/queries/account";
import { getCurrentUser } from "@/lib/dal";

/** Per-user buttons. Reads the cookie, so it streams in behind a Suspense fallback. */
export default async function ProductActions({ productId }: { productId: number }) {
  const user = await getCurrentUser();
  const loginHref = `/login?next=${encodeURIComponent(`/products/${productId}`)}`;
  if (!user) {
    return (
      <div className="action-stack">
        <Link href={loginHref} className="primary-btn">Reserve</Link>
        <Link href={loginHref} className="secondary-btn">♡ Add to wishlist</Link>
        <p className="muted">You&apos;ll be asked to log in first, then brought straight back here.</p>
      </div>
    );
  }
  const wishlisted = await queryIsWishlisted(user.id, productId);
  return (
    <div className="action-stack">
      {user.role === "buyer" ? <ReserveForm productId={productId} /> : <p className="muted">Log in with a buyer account to reserve items.</p>}
      <WishlistButton productId={productId} initial={wishlisted} />
    </div>
  );
}

export function ProductActionsSkeleton() {
  return (
    <div className="action-stack" aria-hidden>
      <div className="skeleton skeleton-line" style={{ height: 44, width: 160 }} />
      <div className="skeleton skeleton-line" style={{ height: 44, width: 200 }} />
    </div>
  );
}
