import type { Metadata } from "next";
import SubmitButton from "@/components/SubmitButton";
import StatusPill from "@/components/StatusPill";
import { removeListingAction } from "@/actions/admin";
import { queryAdminProducts } from "@/db/queries/admin";
import { requireRole } from "@/lib/dal";
import { formatPrice } from "@/lib/money";

export const metadata: Metadata = { title: "Manage Listings", robots: { index: false } };

export default async function ManageProducts({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireRole("admin");
  const q = ((await searchParams).q ?? "").slice(0, 80);
  const products = await queryAdminProducts(q);
  return (
    <div>
      <h1>Listings</h1>
      <form className="inline-form" role="search">
        <input name="q" defaultValue={q} placeholder="Search listings…" aria-label="Search listings" />
        <button type="submit" className="secondary-btn">Search</button>
      </form>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>Product</th><th>Vendor</th><th>Price</th><th>Stock</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id}>
                <td>{p.title}</td><td>{p.vendorName}</td><td>{formatPrice(p.priceCents)}</td><td>{p.stock}</td>
                <td><StatusPill status={p.status} /></td>
                <td>
                  <form action={removeListingAction}>
                    <input type="hidden" name="productId" value={p.id} />
                    <SubmitButton className="link-btn danger" pendingText="…">Remove</SubmitButton>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted">Showing up to 50 listings. Products with order history are unpublished instead of deleted.</p>
    </div>
  );
}
