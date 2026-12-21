import Rating from "@/components/Rating";
import ReviewForm from "@/components/ReviewForm";
import { queryCanReview } from "@/db/queries/account";
import { queryReviews } from "@/db/queries/catalogue";
import { getCurrentUser } from "@/lib/dal";

/** Dynamic (uncached) and streamed in after the static product shell. */
export default async function Reviews({ productId }: { productId: number }) {
  const [reviews, user] = await Promise.all([queryReviews(productId), getCurrentUser()]);
  const eligibility = user?.role === "buyer" ? await queryCanReview(user.id, productId) : null;
  return (
    <div>
      {eligibility?.eligible && !eligibility.already ? <ReviewForm productId={productId} /> : null}
      {reviews.length === 0 ? (
        <p className="muted">No reviews yet.</p>
      ) : (
        <ul className="review-list">
          {reviews.map((r) => (
            <li key={r.id}>
              <Rating value={r.rating} count={1} />
              <p>{r.body}</p>
              <p className="muted">{r.authorName} · {r.createdAt}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ReviewsSkeleton() {
  return (
    <div role="status" aria-label="Loading reviews">
      <div className="skeleton skeleton-line" />
      <div className="skeleton skeleton-line" style={{ width: "60%" }} />
    </div>
  );
}
