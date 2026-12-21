import type { Metadata } from "next";
import Link from "next/link";
import SubmitButton from "@/components/SubmitButton";
import { removeReviewAction } from "@/actions/admin";
import { queryOrdersByStatus, queryRecentReviews, queryTopVendors } from "@/db/queries/admin";
import { requireRole } from "@/lib/dal";
import { formatPrice } from "@/lib/money";

export const metadata: Metadata = { title: "Reports", robots: { index: false } };

export default async function Reports() {
  await requireRole("admin");
  const [byStatus, topVendors, reviews] = await Promise.all([queryOrdersByStatus(), queryTopVendors(), queryRecentReviews()]);
  return (
    <div>
      <h1>Platform reports</h1>
      <h2>Orders by status</h2>
      <ul className="chip-row">{byStatus.map((s) => <li key={s.status} className="chip">{s.status}: {s.count}</li>)}</ul>
      <h2>Top vendors by completed sales</h2>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>Vendor</th><th>Orders</th><th>Revenue</th></tr></thead>
          <tbody>{topVendors.map((v) => <tr key={v.slug}><td><Link href={`/vendors/${v.slug}`}>{v.name}</Link></td><td>{v.orders}</td><td>{formatPrice(v.revenueCents)}</td></tr>)}</tbody>
        </table>
      </div>
      <h2>Recent reviews (moderation)</h2>
      <ul className="review-list">
        {reviews.map((r) => (
          <li key={r.id}>
            <p><strong>{r.productTitle}</strong> · {r.rating}★ · {r.authorName}</p>
            <p>{r.body}</p>
            <form action={removeReviewAction}>
              <input type="hidden" name="reviewId" value={r.id} />
              <SubmitButton className="link-btn danger" pendingText="…">Remove review</SubmitButton>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
