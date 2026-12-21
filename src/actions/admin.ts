"use server";

import { redirect } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { categories, products, reviews, vendors } from "@/db/schema";
import { actionUser } from "./guard";
import { idSchema } from "@/lib/validation";
import { invalidateCatalogue } from "@/lib/revalidate";
import { logger } from "@/lib/logger";
import { z } from "zod";

const statusSchema = z.enum(["pending", "approved", "suspended"]);

export async function setVendorStatusAction(formData: FormData): Promise<void> {
  const admin = await actionUser("admin");
  if (!admin) redirect("/login");
  const id = idSchema.safeParse(formData.get("vendorId"));
  const status = statusSchema.safeParse(formData.get("status"));
  if (!id.success || !status.success) return;
  const [v] = await db.update(vendors).set({ status: status.data }).where(eq(vendors.id, id.data)).returning({ slug: vendors.slug });
  if (v) {
    logger.info("vendor status changed", { vendorId: id.data, status: status.data, by: admin.id });
    // Visibility of every one of this vendor's products changed: expire catalogue + vendor caches now.
    invalidateCatalogue({ vendorSlug: v.slug }, "now");
  }
  redirect("/admin/vendors");
}

/** Removes a listing. Products with order history are unpublished instead of deleted. */
export async function removeListingAction(formData: FormData): Promise<void> {
  const admin = await actionUser("admin");
  if (!admin) redirect("/login");
  const id = idSchema.safeParse(formData.get("productId"));
  if (!id.success) return;
  const [p] = await db
    .select({ id: products.id, vendorSlug: vendors.slug, categoryPath: categories.path })
    .from(products)
    .innerJoin(vendors, eq(vendors.id, products.vendorId))
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(eq(products.id, id.data))
    .limit(1);
  if (!p) redirect("/admin/products");
  const used = await db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM order_items WHERE product_id = ${id.data}`);
  if (used.rows[0].n > 0) await db.update(products).set({ status: "draft", updatedAt: new Date() }).where(eq(products.id, id.data));
  else await db.delete(products).where(eq(products.id, id.data));
  logger.info("listing removed", { productId: id.data, by: admin.id });
  invalidateCatalogue({ productId: id.data, vendorSlug: p.vendorSlug, categoryPath: p.categoryPath }, "now");
  redirect("/admin/products");
}

export async function removeReviewAction(formData: FormData): Promise<void> {
  const admin = await actionUser("admin");
  if (!admin) redirect("/login");
  const id = idSchema.safeParse(formData.get("reviewId"));
  if (!id.success) return;
  const removed = await db.delete(reviews).where(and(eq(reviews.id, id.data))).returning({ productId: reviews.productId });
  if (removed[0]) invalidateCatalogue({ productId: removed[0].productId }, "now");
  redirect("/admin/reports");
}
