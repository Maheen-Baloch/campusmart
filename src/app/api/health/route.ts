import { sql } from "drizzle-orm";
import { db } from "@/db";
import { NO_STORE, jsonError } from "@/lib/api";
import { logger } from "@/lib/logger";

/** GET /api/health: liveness + database round-trip. 503 when the database is unreachable. */
export async function GET(request: Request) {
  void request.url; // reading the request opts this handler out of prerendering
  const started = performance.now();
  try {
    await db.execute(sql`SELECT 1`);
    return Response.json({ status: "ok", db: "up", latencyMs: Math.round(performance.now() - started) }, { headers: NO_STORE });
  } catch (err) {
    logger.error("health check failed", { error: String((err as Error).message) });
    return jsonError(503, "db_unavailable", "Database is unreachable", undefined, NO_STORE);
  }
}
