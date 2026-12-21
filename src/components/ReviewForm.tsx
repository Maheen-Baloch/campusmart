"use client";

import { useActionState } from "react";
import { postReviewAction } from "@/actions/social";
import SubmitButton from "./SubmitButton";
import { FieldError, FormMessage } from "./FormField";

export default function ReviewForm({ productId }: { productId: number }) {
  const [state, action] = useActionState(postReviewAction, {});
  if (state.ok) return <FormMessage message={state.message} ok />;
  return (
    <form action={action} className="review-form">
      <h3>Write a review</h3>
      <input type="hidden" name="productId" value={productId} />
      <label>
        Rating
        <select name="rating" defaultValue={state.values?.rating ?? ""} aria-describedby="rating-err">
          <option value="">Choose…</option>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>{n} star{n > 1 ? "s" : ""}</option>
          ))}
        </select>
      </label>
      <FieldError id="rating-err" errors={state.errors?.rating} />
      <label>
        Your review
        <textarea name="body" rows={3} defaultValue={state.values?.body ?? ""} aria-describedby="body-err" />
      </label>
      <FieldError id="body-err" errors={state.errors?.body} />
      <FormMessage message={state.message} ok={state.ok} />
      <SubmitButton pendingText="Posting…">Post review</SubmitButton>
    </form>
  );
}
