import { z } from "zod";
import { parsePriceToCents } from "./money";
import { CONDITIONS, SORTS, type Sort } from "./constants";

// Re-exported so server code can keep importing them from here. Client Components must import
// from "./constants" instead, or Zod ends up in the browser bundle.
export { CONDITIONS, SORTS, type Sort };

export type FieldErrors = Record<string, string[]>;

/** Flattens a ZodError into { field: [messages] } for forms. */
export function fieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.length ? String(issue.path[0]) : "_form";
    (out[key] ??= []).push(issue.message);
  }
  return out;
}

const email = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Email is required")
  .max(254)
  .pipe(z.email("Enter a valid email address"));

const password = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password must be at most 72 characters")
  .regex(/[A-Za-z]/, "Password must contain a letter")
  .regex(/\d/, "Password must contain a number");

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password is required").max(72),
});

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
    email,
    password,
    role: z.enum(["buyer", "vendor"], { error: "Choose an account type" }),
    vendorName: z.string().trim().max(80).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.role === "vendor" && (!v.vendorName || v.vendorName.length < 3)) {
      ctx.addIssue({ code: "custom", path: ["vendorName"], message: "Store name must be at least 3 characters" });
    }
  });

export const productSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(120),
  description: z.string().trim().max(2000, "Description is too long").default(""),
  price: z
    .string()
    .trim()
    .transform((s, ctx) => {
      const cents = parsePriceToCents(s);
      if (cents === null || cents <= 0 || cents > 100_000_000) {
        ctx.addIssue({ code: "custom", message: "Enter a valid price, e.g. 2500 or 2500.50" });
        return z.NEVER;
      }
      return cents;
    }),
  stock: z.coerce.number({ error: "Stock must be a number" }).int("Stock must be a whole number").min(0).max(100_000),
  categoryId: z.coerce.number({ error: "Choose a category" }).int().positive("Choose a category"),
  condition: z.enum(CONDITIONS, { error: "Choose a condition" }),
});

export const reserveSchema = z.object({
  productId: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1").max(10, "You can reserve at most 10 at once"),
});

export const reviewSchema = z.object({
  productId: z.coerce.number().int().positive(),
  rating: z.coerce.number({ error: "Choose a rating" }).int().min(1, "Choose a rating").max(5),
  body: z.string().trim().min(5, "Review must be at least 5 characters").max(1000, "Review is too long"),
});

export const idSchema = z.coerce.number().int().positive();

export const orderStatusSchema = z.object({
  orderId: idSchema,
  status: z.enum(["confirmed", "completed", "cancelled"]),
});

export const revalidateSchema = z
  .object({
    tag: z.string().min(1).max(128).optional(),
    path: z.string().startsWith("/").max(256).optional(),
  })
  .refine((v) => v.tag || v.path, { message: "Provide a tag or a path" });

/* ---------- Catalogue query parameters (shared by the page and GET /api/products) ---------- */

export type CatalogueParams = {
  q: string;
  category: string;
  minCents: number | null;
  maxCents: number | null;
  sort: Sort;
  cursor: string;
  dir: "next" | "prev";
  page: number;
  limit: number;
};

type Raw = Record<string, string | string[] | undefined> | URLSearchParams;

function pick(raw: Raw, key: string): string {
  const v = raw instanceof URLSearchParams ? raw.get(key) : raw[key];
  const s = Array.isArray(v) ? v[0] : v;
  return typeof s === "string" ? s : "";
}

function rupeesToCents(s: string): number | null {
  if (!/^\d{1,9}$/.test(s.trim())) return null;
  return Number(s) * 100;
}

/** Normalises untrusted URL params into a safe, canonical object (also keeps cache keys tidy). */
export function parseCatalogueParams(raw: Raw, defaults: Partial<CatalogueParams> = {}): CatalogueParams {
  const sortRaw = pick(raw, "sort");
  const category = pick(raw, "category").toLowerCase().trim();
  const page = Number.parseInt(pick(raw, "page"), 10);
  const limit = Number.parseInt(pick(raw, "limit"), 10);
  return {
    q: pick(raw, "q").trim().replace(/\s+/g, " ").slice(0, 80),
    category: /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*){0,3}$/.test(category) ? category : "",
    minCents: rupeesToCents(pick(raw, "min")),
    maxCents: rupeesToCents(pick(raw, "max")),
    sort: (SORTS as readonly string[]).includes(sortRaw) ? (sortRaw as Sort) : "newest",
    cursor: pick(raw, "cursor").slice(0, 200),
    dir: pick(raw, "dir") === "prev" ? "prev" : "next",
    page: Number.isFinite(page) && page > 0 && page < 10_000 ? page : 1,
    limit: Number.isFinite(limit) ? Math.min(Math.max(limit, 1), 50) : (defaults.limit ?? 12),
  };
}
