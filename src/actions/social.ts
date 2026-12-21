"use server";

import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { reviews, wishlistItems } from "@/db/schema";
import { queryCanReview } from "@/db/queries/account";
import { actionUser } from "./guard";
import { fieldErrors, idSchema, reviewSchema } from "@/lib/validation";
import { invalidateCatalogue } from "@/lib/revalidate";
import type { FormState } from "./types";

export type WishlistResult = { ok: boolean; wishlisted?: boolean; message?: string };

export async function toggleWishlistAction(productId: number): Promise<WishlistResult> {
  const user = await actionUser(["buyer", "vendor", "admin"]);
  if (!user) return { ok: false, message: "Log in to use your wishlist." };
  const id = idSchema.safeParse(productId);
  if (!id.success) return { ok: false, message: "Invalid product." };

  const removed = await db
    .delete(wishlistItems)
    .where(and(eq(wishlistItems.userId, user.id), eq(wishlistItems.productId, id.data)))
    .returning({ id: wishlistItems.productId });
  if (removed.length) return { ok: true, wishlisted: false };
  try {
    await db.insert(wishlistItems).values({ userId: user.id, productId: id.data }).onConflictDoNothing();
  } catch (err) {
    // 23503 = foreign_key_violation (product does not exist)
    if ((err as { code?: string }).code === "23503") return { ok: false, message: "Product not found." };
    throw err;
  }
  return { ok: true, wishlisted: true };
}

/** Only buyers with a COMPLETED order for the product may review it, once per product. */
export async function postReviewAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await actionUser("buyer");
  if (!user) return { message: "Log in with a buyer account to write a review." };
  const parsed = reviewSchema.safeParse({
    productId: formData.get("productId"),
    rating: formData.get("rating"),
    body: formData.get("body"),
  });
  if (!parsed.success) {
    return { errors: fieldErrors(parsed.error), values: { body: String(formData.get("body") ?? ""), rating: String(formData.get("rating") ?? "") } };
  }
  const { productId, rating, body } = parsed.data;
  const { eligible, already } = await queryCanReview(user.id, productId);
  if (!eligible) return { message: "You can review a product after you have collected it (a completed order)." };
  if (already) return { message: "You have already reviewed this product." };
  try {
    await db.insert(reviews).values({ productId, userId: user.id, rating, body });
  } catch (err) {
    if ((err as { code?: string }).code === "23505") return { message: "You have already reviewed this product." };
    throw err;
  }
  invalidateCatalogue({ productId }, "swr"); // refresh the cached average rating
  return { ok: true, message: "Thanks! Your review has been posted." };
}
