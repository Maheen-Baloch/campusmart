import type { NextRequest } from "next/server";
import { queryCatalogue } from "@/db/queries/catalogue";
import { errors } from "@/lib/api";
import { logger, timed } from "@/lib/logger";
import { parseCatalogueParams } from "@/lib/validation";

/**
 * GET /api/products?q=&category=&min=&max=&sort=&limit=&cursor=&dir=
 * Cursor-paginated JSON search (also feeds the header's search suggestions).
 */
export async function GET(request: NextRequest) {
  const params = parseCatalogueParams(request.nextUrl.searchParams);
  try {
    const result = await timed("api:products", () => queryCatalogue(params), { q: params.q });
    return Response.json(
      {
        items: result.items,
        total: result.total,
        nextCursor: result.nextCursor,
        prevCursor: result.prevCursor,
        hasNext: result.hasNext,
      },
      { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } },
    );
  } catch (err) {
    logger.error("api/products failed", { error: String((err as Error).message) });
    return errors.server();
  }
}
