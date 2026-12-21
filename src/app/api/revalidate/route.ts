import { timingSafeEqual } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { errors } from "@/lib/api";
import { logger } from "@/lib/logger";
import { revalidateSchema } from "@/lib/validation";

function secretMatches(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * POST /api/revalidate   header: x-revalidate-secret: <REVALIDATE_SECRET>
 * body: { "tag": "products" }  or  { "path": "/vendors" }
 * 401 = no/malformed credentials, 403 = wrong secret, 400 = bad body.
 */
export async function POST(request: Request) {
  const expected = process.env.REVALIDATE_SECRET;
  if (!expected) return errors.server("Revalidation is not configured");
  const provided = request.headers.get("x-revalidate-secret");
  if (!provided) return errors.unauthorized("Missing x-revalidate-secret header");
  if (!secretMatches(provided, expected)) {
    logger.warn("revalidate: bad secret");
    return errors.forbidden("Invalid secret");
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errors.badRequest("Body must be valid JSON");
  }
  const parsed = revalidateSchema.safeParse(body);
  if (!parsed.success) return errors.badRequest("Invalid body", parsed.error.issues.map((i) => i.message));
  if (parsed.data.tag) revalidateTag(parsed.data.tag, "max");
  if (parsed.data.path) revalidatePath(parsed.data.path);
  logger.info("revalidated", parsed.data);
  return Response.json({ revalidated: true, ...parsed.data, now: Date.now() });
}
