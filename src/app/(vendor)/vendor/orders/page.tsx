import type { Metadata } from "next";
import OrderStatusForm from "@/components/OrderStatusForm";
import StatusPill from "@/components/StatusPill";
import { queryVendorOrders } from "@/db/queries/vendor";
import { requireVendor } from "@/lib/dal";
import { formatPrice } from "@/lib/money";

export const metadata: Metadata = { title: "Customer Orders", robots: { index: false } };

export default async function VendorOrders() {
  const { vendor } = await requireVendor();
  const orders = await queryVendorOrders(vendor.id);
  return (
    <div>
      <h1>Customer Orders</h1>
      {orders.length === 0 ? (
        <p className="muted">No orders yet.</p>
      ) : (
        <div className="account-list">
          {orders.map((o) => (
            <div className="account-item" key={o.id}>
              <h3>Order #{o.id} <StatusPill status={o.status} /></h3>
              <p>Buyer: {o.buyerName} · {o.createdAt}</p>
              <p>{o.items.map((i) => `${i.quantity} × ${i.title}`).join(", ")}</p>
              <p>Total: {formatPrice(o.totalCents)}</p>
              <OrderStatusForm orderId={o.id} status={o.status} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
