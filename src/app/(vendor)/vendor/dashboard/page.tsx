import type { Metadata } from "next";
import Link from "next/link";
import { queryVendorStats, queryVendorTopProducts } from "@/db/queries/vendor";
import { requireVendor } from "@/lib/dal";
import { formatPrice } from "@/lib/money";

export const metadata: Metadata = { title: "Vendor Dashboard", robots: { index: false } };

export default async function VendorDashboard() {
  const { vendor } = await requireVendor();
  const [stats, top] = await Promise.all([queryVendorStats(vendor.id), queryVendorTopProducts(vendor.id)]);
  return (
    <div>
      <h1>Vendor Dashboard</h1>
      <p>Welcome to <strong>{vendor.name}</strong>. {vendor.status === "approved" ? <Link href={`/vendors/${vendor.slug}`}>View public store →</Link> : null}</p>
      <div className="account-stats">
        <div><h2>{stats.published}/{stats.products}</h2><p>Published / total products</p></div>
        <div><h2>{stats.openOrders}</h2><p>Open orders</p></div>
        <div><h2>{formatPrice(stats.revenueCents)}</h2><p>Revenue ({stats.completedOrders} completed)</p></div>
      </div>
      {stats.lowStock > 0 ? <p className="banner">{stats.lowStock} published product(s) have 3 or fewer items left.</p> : null}
      <h2 style={{ marginTop: 30 }}>Top sellers</h2>
      {top.length === 0 ? (
        <p className="muted">No completed sales yet.</p>
      ) : (
        <ol className="top-list">
          {top.map((t) => (
            <li key={t.id}>{t.title} <span className="muted">· {t.units} sold · {formatPrice(t.revenueCents)}</span></li>
          ))}
        </ol>
      )}
      <p style={{ marginTop: 20 }}><Link href="/vendor/products/new" className="primary-btn">+ New product</Link></p>
    </div>
  );
}
