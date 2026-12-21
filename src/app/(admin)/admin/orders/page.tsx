import type { Metadata } from "next";
import StatusPill from "@/components/StatusPill";
import { queryAdminOrders } from "@/db/queries/admin";
import { requireRole } from "@/lib/dal";
import { formatPrice } from "@/lib/money";

export const metadata: Metadata = { title: "Manage Orders", robots: { index: false } };

export default async function ManageOrders() {
  await requireRole("admin");
  const orders = await queryAdminOrders();
  return (
    <div>
      <h1>Orders</h1>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>#</th><th>Buyer</th><th>Total</th><th>Status</th><th>Placed</th></tr></thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id}><td>{o.id}</td><td>{o.buyerName}</td><td>{formatPrice(o.totalCents)}</td><td><StatusPill status={o.status} /></td><td>{o.createdAt}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted">Latest 100 orders.</p>
    </div>
  );
}
