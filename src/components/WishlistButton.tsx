"use client";

import { useOptimistic, useState, useTransition } from "react";
import { toggleWishlistAction } from "@/actions/social";

export default function WishlistButton({ productId, initial }: { productId: number; initial: boolean }) {
  const [saved, setSaved] = useState(initial);
  const [optimistic, setOptimistic] = useOptimistic(saved);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  return (
    <div>
      <button
        type="button"
        className="secondary-btn"
        aria-pressed={optimistic}
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError("");
            setOptimistic(!optimistic);
            const res = await toggleWishlistAction(productId);
            if (res.ok) setSaved(res.wishlisted ?? false);
            else setError(res.message ?? "Could not update wishlist");
          })
        }
      >
        {optimistic ? "♥ In your wishlist" : "♡ Add to wishlist"}
      </button>
      {error ? <p className="field-error" role="alert">{error}</p> : null}
    </div>
  );
}
