import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { updateProductAction } from "@/actions/products";
import ProductForm from "@/components/ProductForm";
import { getCategoryOptions } from "@/db/cached";
import { queryVendorProductForEdit } from "@/db/queries/vendor";
import { requireVendor } from "@/lib/dal";

export const metadata: Metadata = { title: "Edit product", robots: { index: false } };

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const { vendor } = await requireVendor();
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) notFound();
  // Scoped by vendor_id: editing another vendor's product id returns nothing -> 404.
  const product = await queryVendorProductForEdit(Number(id), vendor.id);
  if (!product) notFound();
  const categories = await getCategoryOptions();
  return (
    <div>
      <h1>Edit product</h1>
      <ProductForm
        mode="edit"
        action={updateProductAction.bind(null, product.id)}
        categories={categories}
        initial={{
          title: product.title,
          description: product.description,
          price: String(product.priceCents / 100),
          stock: String(product.stock),
          categoryId: String(product.categoryId),
          condition: product.condition,
          status: product.status,
          images: product.images,
        }}
      />
    </div>
  );
}
