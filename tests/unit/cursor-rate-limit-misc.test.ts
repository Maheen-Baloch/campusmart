import { describe, expect, it } from "vitest";
import { decodeCursor, encodeCursor } from "@/lib/cursor";
import { RateLimiter } from "@/lib/rate-limit";
import { slugify } from "@/lib/slug";
import { escapeLike } from "@/db/queries/catalogue";
import { canTransition } from "@/db/orders";
import { checkImage, sniffImageType, FILE_NAME_RE } from "@/lib/upload";
import { signSession, verifySession } from "@/lib/session";

describe("keyset cursor", () => {
  it("round-trips", () => expect(decodeCursor(encodeCursor({ v: 1500, id: 42 }))).toEqual({ v: 1500, id: 42 }));
  it("rejects tampered input", () => {
    expect(decodeCursor("not-base64-json")).toBeNull();
    expect(decodeCursor(Buffer.from('{"v":{"x":1},"id":1}').toString("base64url"))).toBeNull();
    expect(decodeCursor(Buffer.from('{"v":1,"id":"1; DROP"}').toString("base64url"))).toBeNull();
    expect(decodeCursor("")).toBeNull();
  });
});

describe("RateLimiter", () => {
  it("allows N hits then blocks until the window resets", () => {
    const rl = new RateLimiter(3, 1000);
    const t = 1_000_000;
    expect([1, 2, 3].every(() => rl.hit("k", t).allowed)).toBe(true);
    const blocked = rl.hit("k", t + 10);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
    expect(rl.hit("k", t + 1500).allowed).toBe(true);
  });
  it("tracks keys independently and supports reset", () => {
    const rl = new RateLimiter(1, 1000);
    expect(rl.hit("a", 0).allowed).toBe(true);
    expect(rl.hit("a", 1).allowed).toBe(false);
    expect(rl.hit("b", 1).allowed).toBe(true);
    rl.reset("a");
    expect(rl.hit("a", 2).allowed).toBe(true);
  });
});

describe("slugify", () => {
  it("makes URL-safe slugs", () => {
    expect(slugify("  Campus Électronics & Co.! ")).toBe("campus-electronics-co");
    expect(slugify("---")).toBe("");
  });
});

describe("escapeLike", () => {
  it("escapes LIKE wildcards so users cannot widen a search", () => expect(escapeLike("50%_off\\")).toBe("50\\%\\_off\\\\"));
});

describe("order status rules", () => {
  it("follows reserved -> confirmed -> completed", () => {
    expect(canTransition("reserved", "confirmed", "vendor")).toBe(true);
    expect(canTransition("confirmed", "completed", "vendor")).toBe(true);
    expect(canTransition("reserved", "completed", "vendor")).toBe(false);
  });
  it("final states are final", () => {
    expect(canTransition("completed", "cancelled", "admin")).toBe(false);
    expect(canTransition("cancelled", "reserved", "admin")).toBe(false);
  });
  it("buyers may only cancel a fresh reservation", () => {
    expect(canTransition("reserved", "cancelled", "buyer")).toBe(true);
    expect(canTransition("confirmed", "cancelled", "buyer")).toBe(false);
    expect(canTransition("reserved", "confirmed", "buyer")).toBe(false);
  });
});

describe("image upload checks", () => {
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
  const webp = Uint8Array.from([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBP")]);
  it("recognises real image signatures", () => {
    expect(sniffImageType(png)).toBe("image/png");
    expect(sniffImageType(jpg)).toBe("image/jpeg");
    expect(sniffImageType(webp)).toBe("image/webp");
  });
  it("rejects scripts renamed to .png, empty and oversized files", () => {
    expect(sniffImageType(new TextEncoder().encode("<?php echo 1;"))).toBeNull();
    expect(checkImage("a.png", 0, png).ok).toBe(false);
    expect(checkImage("a.png", 3 * 1024 * 1024, png).ok).toBe(false);
    expect(checkImage("evil.png", 10, new TextEncoder().encode("<script>")).ok).toBe(false);
    expect(checkImage("ok.png", 1000, png)).toMatchObject({ ok: true, ext: "png" });
  });
  it("only serves UUID-named files (no path traversal)", () => {
    expect(FILE_NAME_RE.test("123e4567-e89b-12d3-a456-426614174000.png")).toBe(true);
    expect(FILE_NAME_RE.test("../../etc/passwd")).toBe(false);
    expect(FILE_NAME_RE.test("123e4567-e89b-12d3-a456-426614174000.svg")).toBe(false);
  });
});

describe("session tokens", () => {
  it("signs and verifies", async () => {
    const token = await signSession({ sub: 7, role: "vendor" });
    expect(await verifySession(token)).toEqual({ sub: 7, role: "vendor" });
  });
  it("rejects tampered, garbage and missing tokens", async () => {
    const token = await signSession({ sub: 7, role: "buyer" });
    const [h, p, s] = token.split(".");
    const forgedPayload = Buffer.from(JSON.stringify({ sub: "7", role: "admin" })).toString("base64url");
    expect(await verifySession(`${h}.${forgedPayload}.${s}`)).toBeNull();
    expect(await verifySession(token.slice(0, -3) + "abc")).toBeNull();
    expect(await verifySession("garbage")).toBeNull();
    expect(await verifySession(undefined)).toBeNull();
    expect(p).toBeTruthy();
  });
});
