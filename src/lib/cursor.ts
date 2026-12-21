/** Opaque keyset-pagination cursors: base64url(JSON). Validated strictly on decode. */
export type Cursor = { v: string | number; id: number };

export function encodeCursor(c: Cursor): string {
  return Buffer.from(JSON.stringify(c)).toString("base64url");
}

export function decodeCursor(raw: string | null | undefined): Cursor | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as unknown;
    if (
      parsed &&
      typeof parsed === "object" &&
      "id" in parsed &&
      "v" in parsed &&
      Number.isInteger((parsed as Cursor).id) &&
      (typeof (parsed as Cursor).v === "number" || typeof (parsed as Cursor).v === "string")
    ) {
      const c = parsed as Cursor;
      if (typeof c.v === "string" && c.v.length > 64) return null;
      return { v: c.v, id: c.id };
    }
    return null;
  } catch {
    return null;
  }
}
