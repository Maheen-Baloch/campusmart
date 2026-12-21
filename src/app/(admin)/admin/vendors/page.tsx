import type { Metadata } from "next";
import Link from "next/link";
import StatusPill from "@/components/StatusPill";
import SubmitButton from "@/components/SubmitButton";
import { setVendorStatusAction } from "@/actions/admin";
import { queryAdminVendors } from "@/db/queries/admin";
import { requireRole } from "@/lib/dal";

export const metadata: Metadata = { title: "Manage Vendors", robots: { index: false } };

export default async function ManageVendors({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireRole("admin");
  const { status } = await searchParams;
  const vendors = await queryAdminVendors(status);
  return (
    <div>
      <h1>Vendors</h1>
      <nav className="chip-row" aria-label="Filter by status">
        {["", "pending", "approved", "suspended"].map((s) => (
          <Link key={s} href={s ? `/admin/vendors?status=${s}` : "/admin/vendors"} className={`chip ${(status ?? "") === s ? "chip-active" : ""}`}>
            {s || "all"}
          </Link>
        ))}
      </nav>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>Store</th><th>Owner</th><th>Products</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            {vendors.map((v) => (
              <tr key={v.id}>
                <td>{v.name}</td>
                <td>{v.ownerName}<br /><span className="muted">{v.ownerEmail}</span></td>
                <td>{v.productCount}</td>
                <td><StatusPill status={v.status} /></td>
                <td className="actions">
                  {(["approved", "suspended"] as const).filter((t) => t !== v.status).map((target) => (
                    <form action={setVendorStatusAction} key={target}>
                      <input type="hidden" name="vendorId" value={v.id} />
                      <input type="hidden" name="status" value={target} />
                      <SubmitButton className={target === "approved" ? "link-btn" : "link-btn danger"} pendingText="…">
                        {target === "approved" ? "Approve" : "Suspend"}
                      </SubmitButton>
                    </form>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
