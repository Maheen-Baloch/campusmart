"use client";

import { useActionState } from "react";
import Image from "next/image";
import SubmitButton from "./SubmitButton";
import { FieldError, FormMessage } from "./FormField";
import type { FormState } from "@/actions/types";
import { CONDITIONS } from "@/lib/constants"; // not "@/lib/validation": that would ship Zod to the browser

type Initial = {
  title: string;
  description: string;
  price: string;
  stock: string;
  categoryId: string;
  condition: string;
  status?: "draft" | "published";
  images?: { id: number; url: string }[];
};

export default function ProductForm({
  action,
  categories,
  initial,
  mode,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  categories: { id: number; name: string; path: string; depth: number }[];
  initial: Initial;
  mode: "create" | "edit";
}) {
  const [state, formAction] = useActionState(action, {});
  const v = { ...initial, ...(state.values ?? {}) };
  return (
    <form action={formAction} className="stack-form" encType="multipart/form-data" noValidate>
      <label htmlFor="title">Title</label>
      <input id="title" name="title" defaultValue={v.title} aria-describedby="title-err" required />
      <FieldError id="title-err" errors={state.errors?.title} />

      <label htmlFor="description">Description</label>
      <textarea id="description" name="description" rows={4} defaultValue={v.description} aria-describedby="desc-err" />
      <FieldError id="desc-err" errors={state.errors?.description} />

      <div className="two-col">
        <div>
          <label htmlFor="price">Price (Rs.)</label>
          <input id="price" name="price" inputMode="decimal" defaultValue={v.price} aria-describedby="price-err" required />
          <FieldError id="price-err" errors={state.errors?.price} />
        </div>
        <div>
          <label htmlFor="stock">Stock</label>
          <input id="stock" name="stock" type="number" min={0} defaultValue={v.stock} aria-describedby="stock-err" required />
          <FieldError id="stock-err" errors={state.errors?.stock} />
        </div>
      </div>

      <div className="two-col">
        <div>
          <label htmlFor="categoryId">Category</label>
          <select id="categoryId" name="categoryId" defaultValue={v.categoryId} aria-describedby="cat-err">
            <option value="">Choose…</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{"— ".repeat(c.depth)}{c.name}</option>
            ))}
          </select>
          <FieldError id="cat-err" errors={state.errors?.categoryId} />
        </div>
        <div>
          <label htmlFor="condition">Condition</label>
          <select id="condition" name="condition" defaultValue={v.condition}>
            {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
          </select>
          <FieldError id="cond-err" errors={state.errors?.condition} />
        </div>
      </div>

      {initial.images?.length ? (
        <fieldset>
          <legend>Current images (tick to remove)</legend>
          <div className="thumb-row">
            {initial.images.map((img) => (
              <label key={img.id} className="thumb">
                <Image src={img.url} alt="" width={80} height={80} />
                <input type="checkbox" name="removeImage" value={img.id} /> Remove
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      <label htmlFor="images">Add images (JPEG, PNG or WebP, max 2 MB each, up to 5 total)</label>
      <input id="images" name="images" type="file" multiple accept="image/jpeg,image/png,image/webp" aria-describedby="img-err" />
      <FieldError id="img-err" errors={state.errors?.images} />

      <FormMessage message={state.message} />
      <div className="btn-row">
        {mode === "create" ? (
          <>
            <SubmitButton name="intent" value="draft" className="secondary-btn">Save as draft</SubmitButton>
            <SubmitButton name="intent" value="publish">Publish now</SubmitButton>
          </>
        ) : (
          <>
            <SubmitButton name="intent" value="save" className="secondary-btn">Save changes</SubmitButton>
            <SubmitButton name="intent" value="publish">{initial.status === "published" ? "Save & publish now" : "Publish now"}</SubmitButton>
            {initial.status === "published" ? <SubmitButton name="intent" value="draft" className="secondary-btn">Unpublish</SubmitButton> : null}
          </>
        )}
      </div>
      <p className="muted">
        “Save changes” updates the public page within about a minute. “Publish now” makes it visible immediately.
      </p>
    </form>
  );
}
