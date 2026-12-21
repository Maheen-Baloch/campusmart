"use server";

import { redirect } from "next/navigation";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { categories, productImages, products } from "@/db/schema";
import { requireVendorForAction } from "./vendor-guard";
import { invalidateCatalogue } from "@/lib/revalidate";
import { fieldErrors, productSchema } from "@/lib/validation";
import { MAX_IMAGES, saveImage } from "@/lib/upload";
import { timed } from "@/lib/logger";
import type { FormState } from "./types";

function readProduct(formData: FormData) {
  return productSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") ?? "",
    price: formData.get("price") ?? "",
    stock: formData.get("stock"),
    categoryId: formData.get("categoryId"),
    condition: formData.get("condition"),
  });
}

function echo(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of ["title", "description", "price", "stock", "categoryId", "condition"]) out[k] = String(formData.get(k) ?? "");
  return out;
}

function newFiles(formData: FormData): File[] {
  return formData.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
}

async function categoryPath(categoryId: number): Promise<string | undefined> {
  const [c] = await db.select({ path: categories.path }).from(categories).where(eq(categories.id, categoryId)).limit(1);
  return c?.path;
}

export async function createProductAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireVendorForAction();
  if (!ctx) return { message: "Please log in with a vendor account." };
  const parsed = readProduct(formData);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: echo(formData) };
  const files = newFiles(formData);
  if (files.length > MAX_IMAGES) return { errors: { images: [`You can upload at most ${MAX_IMAGES} images`] }, values: echo(formData) };
  const cat = await categoryPath(parsed.data.categoryId);
  if (!cat) return { errors: { categoryId: ["Choose a valid category"] }, values: echo(formData) };

  const urls: string[] = [];
  for (const f of files) {
    const saved = await saveImage(f);
    if ("error" in saved) return { errors: { images: [saved.error] }, values: echo(formData) };
    urls.push(saved.url);
  }
  const publish = formData.get("intent") === "publish";
  const id = await timed("action:createProduct", () =>
    db.transaction(async (tx) => {
      const [p] = await tx
        .insert(products)
        .values({ ...parsed.data, priceCents: parsed.data.price, vendorId: ctx.vendor.id, status: publish ? "published" : "draft" })
        .returning({ id: products.id });
      if (urls.length) await tx.insert(productImages).values(urls.map((url, position) => ({ productId: p.id, url, position })));
      return p.id;
    }),
  );
  invalidateCatalogue({ productId: id, vendorSlug: ctx.vendor.slug, categoryPath: cat }, publish ? "now" : "swr");
  redirect("/vendor/products");
}

export async function updateProductAction(productId: number, _prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireVendorForAction();
  if (!ctx) return { message: "Please log in with a vendor account." };
  const parsed = readProduct(formData);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: echo(formData) };

  // Ownership check: the UPDATE below is also scoped by vendor_id, but we fail early with a clear message.
  const [existing] = await db
    .select({ id: products.id, categoryId: products.categoryId })
    .from(products)
    .where(and(eq(products.id, productId), eq(products.vendorId, ctx.vendor.id)))
    .limit(1);
  if (!existing) return { message: "Product not found." };

  const cat = await categoryPath(parsed.data.categoryId);
  if (!cat) return { errors: { categoryId: ["Choose a valid category"] }, values: echo(formData) };

  const removeIds = formData.getAll("removeImage").map(Number).filter(Number.isInteger);
  const files = newFiles(formData);
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(productImages)
    .where(and(eq(productImages.productId, productId), removeIds.length ? sql`${productImages.id} NOT IN ${removeIds}` : sql`true`));
  if (count + files.length > MAX_IMAGES) {
    return { errors: { images: [`A product can have at most ${MAX_IMAGES} images (you would have ${count + files.length})`] }, values: echo(formData) };
  }
  const urls: string[] = [];
  for (const f of files) {
    const saved = await saveImage(f);
    if ("error" in saved) return { errors: { images: [saved.error] }, values: echo(formData) };
    urls.push(saved.url);
  }

  const intent = formData.get("intent");
  const status = intent === "publish" ? "published" : intent === "draft" ? "draft" : undefined;
  const oldCat = await categoryPath(existing.categoryId);
  await timed("action:updateProduct", () =>
    db.transaction(async (tx) => {
      await tx
        .update(products)
        .set({
          title: parsed.data.title,
          description: parsed.data.description,
          priceCents: parsed.data.price,
          stock: parsed.data.stock,
          categoryId: parsed.data.categoryId,
          condition: parsed.data.condition,
          ...(status ? { status } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(products.id, productId), eq(products.vendorId, ctx.vendor.id)));
      if (removeIds.length) await tx.delete(productImages).where(and(eq(productImages.productId, productId), inArray(productImages.id, removeIds)));
      if (urls.length) {
        const [{ max }] = await tx.select({ max: sql<number>`coalesce(max(${productImages.position}), -1)::int` }).from(productImages).where(eq(productImages.productId, productId));
        await tx.insert(productImages).values(urls.map((url, i) => ({ productId, url, position: max + 1 + i })));
      }
    }),
  );
  // "Publish now" expires the cache immediately; a plain save uses stale-while-revalidate.
  const now = intent === "publish";
  invalidateCatalogue({ productId, vendorSlug: ctx.vendor.slug, categoryPath: cat }, now ? "now" : "swr");
  if (oldCat && oldCat !== cat) invalidateCatalogue({ categoryPath: oldCat }, now ? "now" : "swr");
  redirect("/vendor/products");
}

/** Deletes a product, or unpublishes it when it already has orders (order history must stay intact). */
export async function deleteProductAction(productId: number): Promise<void> {
  const ctx = await requireVendorForAction();
  if (!ctx) redirect("/login");
  const [p] = await db
    .select({ id: products.id, categoryId: products.categoryId })
    .from(products)
    .where(and(eq(products.id, productId), eq(products.vendorId, ctx.vendor.id)))
    .limit(1);
  if (!p) redirect("/vendor/products");
  const cat = await categoryPath(p.categoryId);
  const used = await db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM order_items WHERE product_id = ${productId}`);
  if (used.rows[0].n > 0) {
    await db.update(products).set({ status: "draft", updatedAt: new Date() }).where(eq(products.id, productId));
  } else {
    await db.delete(products).where(and(eq(products.id, productId), eq(products.vendorId, ctx.vendor.id)));
  }
  invalidateCatalogue({ productId, vendorSlug: ctx.vendor.slug, categoryPath: cat }, "now");
  redirect("/vendor/products");
}
