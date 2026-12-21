import type { Metadata } from "next";
import Link from "next/link";
import { queryBuyerStats } from "@/db/queries/account";
import { requireUser } from "@/lib/dal";

export const metadata: Metadata = { title: "My Dashboard", robots: { index: false } };

export default async function AccountPage() {
  const user = await requireUser();
  const stats = await queryBuyerStats(user.id);
  return (
    <div>
      <h1>My Dashboard</h1>
      <p>Welcome back, {user.name}!</p>
      <div className="account-stats">
        <div><h2>{stats.total}</h2><p>Total Orders</p></div>
        <div><h2>{stats.open}</h2><p>Open Orders</p></div>
        <div><h2>{stats.wishlist}</h2><p>Wishlist Items</p></div>
      </div>
      <p><Link href="/products" className="primary-btn">Keep shopping</Link></p>
    </div>
  );
}
