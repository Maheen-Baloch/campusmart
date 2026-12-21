"use client";

import { useActionState } from "react";
import { reserveAction } from "@/actions/orders";
import SubmitButton from "./SubmitButton";
import { FieldError, FormMessage } from "./FormField";

export default function ReserveForm({ productId }: { productId: number }) {
  const [state, action] = useActionState(reserveAction, {});
  return (
    <form action={action} className="reserve-form">
      <input type="hidden" name="productId" value={productId} />
      <label>
        Quantity
        <input name="quantity" type="number" min={1} max={10} defaultValue={1} aria-describedby="qty-err" />
      </label>
      <SubmitButton pendingText="Reserving…">Reserve</SubmitButton>
      <FieldError id="qty-err" errors={state.errors?.quantity} />
      <FormMessage message={state.message} ok={state.ok} />
    </form>
  );
}
