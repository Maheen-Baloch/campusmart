import type { Metadata } from "next";
import Link from "next/link";
import StatusPill from "@/components/StatusPill";
import { queryBuyerOrders } from "@/db/queries/account";
import { requireUser } from "@/lib/dal";
import { formatPrice } from "@/lib/money";

export const metadata: Metadata = { title: "My Orders", robots: { index: false } };

export default async function OrdersPage() {
  const user = await requireUser();
  const orders = await queryBuyerOrders(user.id);
  return (
    <div>
      <h1>My Orders</h1>
      {orders.length === 0 ? (
        <p className="muted">You haven&apos;t reserved anything yet. <Link href="/products">Browse products</Link>.</p>
      ) : (
        <div className="account-list">
          {orders.map((o) => (
            <div className="account-item" key={o.id}>
              <h3>Order #{o.id} <StatusPill status={o.status} /></h3>
              <p>{o.items.map((i) => `${i.quantity} × ${i.title}`).join(", ")}</p>
              <p>Total: {formatPrice(o.totalCents)} · {o.createdAt}</p>
              <Link href={`/account/orders/${o.id}`}>View Details</Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
