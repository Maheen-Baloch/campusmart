import { describe, expect, it } from "vitest";
import { formatPrice, lineTotal, parsePriceToCents } from "@/lib/money";

describe("money", () => {
  it("formats whole rupees without decimals", () => expect(formatPrice(250000)).toBe("Rs. 2,500"));
  it("formats paisa with two decimals", () => expect(formatPrice(250050)).toBe("Rs. 2,500.5"));
  it("rejects non-integer minor units", () => expect(() => formatPrice(10.5)).toThrow());
  it("parses plain and comma input", () => {
    expect(parsePriceToCents("2500")).toBe(250000);
    expect(parsePriceToCents("2,500.50")).toBe(250050);
    expect(parsePriceToCents("0.5")).toBe(50);
  });
  it("rejects garbage prices", () => {
    for (const bad of ["", "abc", "-5", "1.234", "1e5", "12 34"]) expect(parsePriceToCents(bad)).toBeNull();
  });
  it("computes line totals in integers", () => expect(lineTotal(1999, 3)).toBe(5997));
});
