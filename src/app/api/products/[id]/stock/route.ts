import { queryStock } from "@/db/queries/catalogue";
import { NO_STORE, errors } from "@/lib/api";
import { logger } from "@/lib/logger";

/** GET /api/products/:id/stock: live stock for the product page badge. Never cached. */
export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^\d{1,9}$/.test(id)) return errors.badRequest("Product id must be a positive integer");
  try {
    const stock = await queryStock(Number(id));
    if (!stock) return errors.notFound("Product not found");
    return Response.json(stock, { headers: NO_STORE });
  } catch (err) {
    logger.error("stock lookup failed", { id, error: String((err as Error).message) });
    return errors.server();
  }
}
