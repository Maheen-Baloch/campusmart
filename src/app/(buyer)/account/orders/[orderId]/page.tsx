import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import StatusPill from "@/components/StatusPill";
import SubmitButton from "@/components/SubmitButton";
import { cancelOrderAction } from "@/actions/orders";
import { queryBuyerOrder } from "@/db/queries/account";
import { requireUser } from "@/lib/dal";
import { formatPrice } from "@/lib/money";

export const metadata: Metadata = { title: "Order details", robots: { index: false } };

export default async function OrderDetails({
  params,
  searchParams,
}: {
  params: Promise<{ orderId: string }>;
  searchParams: Promise<{ reserved?: string }>;
}) {
  const user = await requireUser();
  const { orderId } = await params;
  if (!/^\d{1,9}$/.test(orderId)) notFound();
  // The query is scoped to this buyer, so another user's order id yields "not found" (404).
  const order = await queryBuyerOrder(Number(orderId), user.id);
  if (!order) notFound();
  const justReserved = (await searchParams).reserved === "1";

  return (
    <div>
      <h1>Order #{order.id}</h1>
      {justReserved ? <p className="form-ok" role="status">Reserved! The vendor will confirm your order shortly.</p> : null}
      <p><StatusPill status={order.status} /> · placed {order.createdAt}</p>
      <div className="account-list">
        {order.items.map((i) => (
          <div className="account-item" key={i.productId}>
            <h3><Link href={`/products/${i.productId}`}>{i.title}</Link></h3>
            <p>{i.quantity} × {formatPrice(i.unitPriceCents)}</p>
          </div>
        ))}
      </div>
      <p><strong>Total: {formatPrice(order.totalCents)}</strong></p>
      {order.status === "reserved" ? (
        <form action={cancelOrderAction.bind(null, order.id)}>
          <SubmitButton className="secondary-btn" pendingText="Cancelling…">Cancel reservation</SubmitButton>
        </form>
      ) : null}
      <p><Link href="/account/orders">← Back to Orders</Link></p>
    </div>
  );
}
