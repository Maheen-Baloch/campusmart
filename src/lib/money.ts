/** Money is stored as integer minor units (paisa). 250000 -> "Rs. 2,500". */
const fmt = new Intl.NumberFormat("en-PK", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

export function formatPrice(cents: number): string {
  if (!Number.isInteger(cents)) throw new Error("Price must be an integer number of minor units");
  const rupees = cents / 100;
  return `Rs. ${Number.isInteger(rupees) ? fmt.format(rupees) : fmt.format(Number(rupees.toFixed(2)))}`;
}

/** Parses user input like "2500" or "2,500.50" into minor units. Returns null when invalid. */
export function parsePriceToCents(input: string): number | null {
  const cleaned = input.replace(/,/g, "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, frac = ""] = cleaned.split(".");
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

export function lineTotal(unitPriceCents: number, quantity: number): number {
  return unitPriceCents * quantity;
}
