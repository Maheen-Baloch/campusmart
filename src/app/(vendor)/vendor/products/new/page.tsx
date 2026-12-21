import type { Metadata } from "next";
import { createProductAction } from "@/actions/products";
import ProductForm from "@/components/ProductForm";
import { getCategoryOptions } from "@/db/cached";
import { requireVendor } from "@/lib/dal";

export const metadata: Metadata = { title: "New product", robots: { index: false } };

export default async function NewProduct() {
  await requireVendor();
  const categories = await getCategoryOptions();
  return (
    <div>
      <h1>New product</h1>
      <ProductForm
        mode="create"
        action={createProductAction}
        categories={categories}
        initial={{ title: "", description: "", price: "", stock: "1", categoryId: "", condition: "New" }}
      />
    </div>
  );
}
