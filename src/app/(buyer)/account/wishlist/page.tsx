import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { queryWishlist } from "@/db/queries/account";
import { requireUser } from "@/lib/dal";
import { formatPrice } from "@/lib/money";

export const metadata: Metadata = { title: "My Wishlist", robots: { index: false } };

export default async function WishlistPage() {
  const user = await requireUser();
  const items = await queryWishlist(user.id);
  return (
    <div>
      <h1>My Wishlist</h1>
      {items.length === 0 ? (
        <p className="muted">Nothing saved yet. Tap the heart on any product to save it.</p>
      ) : (
        <div className="account-list">
          {items.map((i) => (
            <div className="account-item wish-item" key={i.productId}>
              <Image src={i.image ?? "/products/placeholder.webp"} alt="" width={72} height={72} />
              <div>
                <h3><Link href={`/products/${i.productId}`}>{i.title}</Link></h3>
                <p>{i.vendorName} · {formatPrice(i.priceCents)}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
