import { errors } from "@/lib/api";
import { readUpload } from "@/lib/upload";

/** Serves vendor-uploaded images from UPLOAD_DIR. File names are random UUIDs; anything else is a 404. */
export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params;
  const file = await readUpload(name);
  if (!file) return errors.notFound("File not found");
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
