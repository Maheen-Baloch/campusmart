import type { Metadata } from "next";
import Link from "next/link";
import { queryAdminStats } from "@/db/queries/admin";
import { requireRole } from "@/lib/dal";
import { formatPrice } from "@/lib/money";

export const metadata: Metadata = { title: "Admin Dashboard", robots: { index: false } };

export default async function AdminDashboard() {
  await requireRole("admin");
  const s = await queryAdminStats();
  return (
    <div>
      <h1>Admin Dashboard</h1>
      <p>Welcome to CampusMart Administration.</p>
      <div className="account-stats">
        <div><h2>{s.users}</h2><p>Users ({s.buyers} buyers)</p></div>
        <div><h2>{s.vendorsApproved}</h2><p>Approved vendors</p></div>
        <div><h2>{s.published}/{s.products}</h2><p>Published / total products</p></div>
        <div><h2>{s.orders}</h2><p>Orders</p></div>
        <div><h2>{formatPrice(s.gmvCents)}</h2><p>Completed sales</p></div>
        <div><h2>{s.reviews}</h2><p>Reviews</p></div>
      </div>
      {s.vendorsPending > 0 ? (
        <p className="banner">{s.vendorsPending} vendor(s) waiting for approval. <Link href="/admin/vendors?status=pending">Review now →</Link></p>
      ) : null}
    </div>
  );
}
