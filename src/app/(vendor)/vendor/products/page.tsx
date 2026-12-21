import type { Metadata } from "next";
import Link from "next/link";
import StatusPill from "@/components/StatusPill";
import SubmitButton from "@/components/SubmitButton";
import { deleteProductAction } from "@/actions/products";
import { queryVendorProducts } from "@/db/queries/vendor";
import { requireVendor } from "@/lib/dal";
import { formatPrice } from "@/lib/money";

export const metadata: Metadata = { title: "My Products", robots: { index: false } };

export default async function VendorProducts() {
  const { vendor } = await requireVendor();
  const items = await queryVendorProducts(vendor.id);
  return (
    <div>
      <div className="row-between">
        <h1>My Products</h1>
        <Link href="/vendor/products/new" className="primary-btn">+ New product</Link>
      </div>
      {items.length === 0 ? (
        <p className="muted">No products yet. Create your first listing.</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {items.map((p) => (
                <tr key={p.id}>
                  <td>{p.title}</td>
                  <td>{p.categoryName}</td>
                  <td>{formatPrice(p.priceCents)}</td>
                  <td>{p.stock}</td>
                  <td><StatusPill status={p.status} /></td>
                  <td className="actions">
                    <Link href={`/vendor/products/${p.id}/edit`}>Edit</Link>
                    <form action={deleteProductAction.bind(null, p.id)}>
                      <SubmitButton className="link-btn danger" pendingText="…">Delete</SubmitButton>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
