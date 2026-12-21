import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export const MAX_IMAGES = 5;
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const ALLOWED = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
type Mime = keyof typeof ALLOWED;

export function sniffImageType(bytes: Uint8Array): Mime | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b)
  )
    return "image/png";
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  )
    return "image/webp";
  return null;
}

export type UploadCheck = { ok: true; mime: Mime; ext: string } | { ok: false; error: string };

export function checkImage(name: string, size: number, head: Uint8Array): UploadCheck {
  if (size === 0) return { ok: false, error: `${name}: file is empty` };
  if (size > MAX_IMAGE_BYTES) return { ok: false, error: `${name}: larger than 2 MB` };
  const mime = sniffImageType(head);
  if (!mime) return { ok: false, error: `${name}: only JPEG, PNG or WebP images are allowed` };
  return { ok: true, mime, ext: ALLOWED[mime] };
}

export function uploadDir(): string {
  return path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR ?? "./uploads");
}

export async function saveImage(file: File): Promise<{ url: string } | { error: string }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkImage(file.name || "image", file.size, bytes);
  if (!check.ok) return { error: check.error };
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const { put } = await import("@vercel/blob");
    const blob = await put(`products/${randomUUID()}.${check.ext}`, Buffer.from(bytes), {
      access: "public",
      contentType: check.mime,
      addRandomSuffix: false,
      cacheControlMaxAge: 31536000,
    });
    return { url: blob.url };
  }
  const dir = uploadDir();
  await mkdir(dir, { recursive: true });
  const name = `${randomUUID()}.${check.ext}`;
  await writeFile(path.join(/*turbopackIgnore: true*/ dir, name), bytes);
  return { url: `/files/${name}` };
}

export const FILE_NAME_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

export async function readUpload(name: string): Promise<{ data: Buffer; contentType: string } | null> {
  if (!FILE_NAME_RE.test(name)) return null;
  const ext = name.split(".").pop() as "jpg" | "png" | "webp";
  try {
    const data = await readFile(path.join(/*turbopackIgnore: true*/ uploadDir(), name));
    const contentType = ext === "jpg" ? "image/jpeg" : ext === "png" ? "image/png" : "image/webp";
    return { data, contentType };
  } catch {
    return null;
  }
}
