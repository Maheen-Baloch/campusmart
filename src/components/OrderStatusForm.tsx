"use client";

import { useActionState } from "react";
import { vendorOrderStatusAction } from "@/actions/orders";
import SubmitButton from "./SubmitButton";
import { FormMessage } from "./FormField";
import type { OrderStatus } from "@/db/schema";

const NEXT: Record<OrderStatus, { status: string; label: string }[]> = {
  reserved: [{ status: "confirmed", label: "Confirm" }, { status: "cancelled", label: "Cancel" }],
  confirmed: [{ status: "completed", label: "Mark completed" }, { status: "cancelled", label: "Cancel" }],
  completed: [],
  cancelled: [],
};

export default function OrderStatusForm({ orderId, status }: { orderId: number; status: OrderStatus }) {
  const [state, action] = useActionState(vendorOrderStatusAction, {});
  const options = NEXT[status];
  if (!options.length && !state.message) return null;
  return (
    <form action={action} className="btn-row">
      <input type="hidden" name="orderId" value={orderId} />
      {options.map((o) => (
        <SubmitButton key={o.status} name="status" value={o.status} className={o.status === "cancelled" ? "secondary-btn" : "primary-btn"}>
          {o.label}
        </SubmitButton>
      ))}
      <FormMessage message={state.message} ok={state.ok} />
    </form>
  );
}
