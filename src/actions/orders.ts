"use server";

import { redirect } from "next/navigation";
import { db } from "@/db";
import { changeOrderStatus, reserveProduct } from "@/db/orders";
import { requireVendorForAction } from "./vendor-guard";
import { actionUser, NOT_ALLOWED } from "./guard";
import { fieldErrors, idSchema, orderStatusSchema, reserveSchema } from "@/lib/validation";
import { logger, timed } from "@/lib/logger";
import { invalidateCatalogue } from "@/lib/revalidate";
import type { FormState } from "./types";

/** Reserve: atomic stock decrement (see src/db/orders.ts). Exactly one of two racing buyers wins. */
export async function reserveAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await actionUser("buyer");
  if (!user) return { message: "Please log in with a buyer account to reserve items." };
  const parsed = reserveSchema.safeParse({ productId: formData.get("productId"), quantity: formData.get("quantity") ?? 1 });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const result = await timed("action:reserve", () => reserveProduct(db, { buyerId: user.id, ...parsed.data }), {
    productId: parsed.data.productId,
  });
  if (!result.ok) {
    logger.info("reservation rejected", { code: result.code, productId: parsed.data.productId });
    return { ok: false, message: result.message };
  }
  redirect(`/account/orders/${result.orderId}?reserved=1`);
}

export async function cancelOrderAction(orderId: number): Promise<void> {
  const user = await actionUser("buyer");
  if (!user) redirect("/login");
  const id = idSchema.safeParse(orderId);
  if (!id.success) redirect("/account/orders");
  const res = await changeOrderStatus(db, { orderId: id.data, to: "cancelled", actor: "buyer", buyerId: user.id });
  if (res.ok) for (const productId of res.productIds) invalidateCatalogue({ productId }, "swr");
  redirect(`/account/orders/${id.data}`);
}

/** Vendor moves one of THEIR orders forward (confirm / complete / cancel). */
export async function vendorOrderStatusAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireVendorForAction();
  if (!ctx) return { message: NOT_ALLOWED };
  const parsed = orderStatusSchema.safeParse({ orderId: formData.get("orderId"), status: formData.get("status") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), message: "Invalid request." };
  const res = await changeOrderStatus(db, {
    orderId: parsed.data.orderId,
    to: parsed.data.status,
    actor: "vendor",
    vendorId: ctx.vendor.id,
  });
  if (!res.ok) return { ok: false, message: res.message };
  for (const productId of res.productIds) invalidateCatalogue({ productId }, "swr");
  return { ok: true, message: `Order #${parsed.data.orderId} marked ${parsed.data.status}.` };
}
