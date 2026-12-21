import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "@/lib/safe-redirect";

describe("safeRedirectPath (open-redirect protection)", () => {
  it("allows same-site paths with query strings", () => {
    expect(safeRedirectPath("/products/5")).toBe("/products/5");
    expect(safeRedirectPath("/products?q=a&sort=price_asc")).toBe("/products?q=a&sort=price_asc");
  });
  it("falls back for missing values", () => {
    expect(safeRedirectPath(undefined)).toBe("/");
    expect(safeRedirectPath("", "/home")).toBe("/home");
  });
  it.each([
    "https://evil.example",
    "http://evil.example/x",
    "//evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "javascript:alert(1)",
    "/%2F%2Fevil.example",
    "/%5Cevil.example",
    "evil.example",
    "/path\nHeader: x",
    "/login",
    "/register?next=/x",
  ])("rejects %j", (bad) => expect(safeRedirectPath(bad)).toBe("/"));
  it("rejects absurdly long values", () => expect(safeRedirectPath("/" + "a".repeat(600))).toBe("/"));
});
