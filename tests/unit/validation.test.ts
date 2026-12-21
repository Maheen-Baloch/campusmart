import { describe, expect, it } from "vitest";
import { fieldErrors, loginSchema, parseCatalogueParams, productSchema, registerSchema, reserveSchema, reviewSchema } from "@/lib/validation";

describe("registerSchema", () => {
  const ok = { name: "Ali Khan", email: " ALI@Example.com ", password: "abcdefg1", role: "buyer" };
  it("normalises email", () => expect(registerSchema.parse(ok).email).toBe("ali@example.com"));
  it("requires a number and a letter in the password", () => {
    expect(registerSchema.safeParse({ ...ok, password: "abcdefgh" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...ok, password: "12345678" }).success).toBe(false);
  });
  it("blocks self-registering as admin", () => expect(registerSchema.safeParse({ ...ok, role: "admin" }).success).toBe(false));
  it("requires a store name for vendors", () => {
    const res = registerSchema.safeParse({ ...ok, role: "vendor" });
    expect(res.success).toBe(false);
    if (!res.success) expect(fieldErrors(res.error).vendorName?.[0]).toMatch(/Store name/);
  });
});

describe("loginSchema", () => {
  it("rejects bad email", () => expect(loginSchema.safeParse({ email: "x", password: "y" }).success).toBe(false));
});

describe("productSchema", () => {
  const ok = { title: "Calculus Book", description: "", price: "1,250.50", stock: "3", categoryId: "4", condition: "Good" };
  it("converts the price to integer paisa", () => expect(productSchema.parse(ok).price).toBe(125050));
  it("rejects zero/negative/odd prices and negative stock", () => {
    expect(productSchema.safeParse({ ...ok, price: "0" }).success).toBe(false);
    expect(productSchema.safeParse({ ...ok, price: "-4" }).success).toBe(false);
    expect(productSchema.safeParse({ ...ok, price: "12.345" }).success).toBe(false);
    expect(productSchema.safeParse({ ...ok, stock: "-1" }).success).toBe(false);
    expect(productSchema.safeParse({ ...ok, stock: "1.5" }).success).toBe(false);
  });
  it("rejects unknown conditions", () => expect(productSchema.safeParse({ ...ok, condition: "Broken" }).success).toBe(false));
});

describe("reserve & review schemas", () => {
  it("limits quantity to 1..10", () => {
    expect(reserveSchema.safeParse({ productId: "1", quantity: "0" }).success).toBe(false);
    expect(reserveSchema.safeParse({ productId: "1", quantity: "11" }).success).toBe(false);
    expect(reserveSchema.parse({ productId: "7", quantity: "3" })).toEqual({ productId: 7, quantity: 3 });
  });
  it("requires a rating 1..5 and a body", () => {
    expect(reviewSchema.safeParse({ productId: 1, rating: 6, body: "good enough" }).success).toBe(false);
    expect(reviewSchema.safeParse({ productId: 1, rating: 4, body: "no" }).success).toBe(false);
    expect(reviewSchema.safeParse({ productId: 1, rating: 4, body: "very good" }).success).toBe(true);
  });
});

describe("parseCatalogueParams (untrusted URL input)", () => {
  it("applies safe defaults", () => {
    const p = parseCatalogueParams({});
    expect(p).toMatchObject({ q: "", category: "", sort: "newest", page: 1, limit: 12, dir: "next", minCents: null, maxCents: null });
  });
  it("converts rupee filters to paisa and ignores junk", () => {
    const p = parseCatalogueParams({ min: "500", max: "abc", sort: "price_desc" });
    expect(p.minCents).toBe(50000);
    expect(p.maxCents).toBeNull();
    expect(p.sort).toBe("price_desc");
  });
  it("rejects SQL-ish category values and unknown sorts", () => {
    expect(parseCatalogueParams({ category: "books'; drop table products;--" }).category).toBe("");
    expect(parseCatalogueParams({ sort: "price; delete" }).sort).toBe("newest");
  });
  it("clamps limit and page", () => {
    expect(parseCatalogueParams({ limit: "5000" }).limit).toBe(50);
    expect(parseCatalogueParams({ page: "-3" }).page).toBe(1);
  });
  it("collapses whitespace and truncates the search term", () => {
    expect(parseCatalogueParams({ q: "  a    b  " }).q).toBe("a b");
    expect(parseCatalogueParams({ q: "x".repeat(500) }).q.length).toBe(80);
  });
  it("works with URLSearchParams too", () => expect(parseCatalogueParams(new URLSearchParams("q=hi&category=books/science")).category).toBe("books/science"));
});
