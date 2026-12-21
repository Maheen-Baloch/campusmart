/**
 * Query instrumentation. Patches pg's Client.query once so that EVERY query (pooled, in a
 * transaction, from Drizzle or raw) is timed:
 *  - queries slower than SLOW_QUERY_MS are logged as warnings (slow-query logging)
 *  - a global counter lets scripts measure "queries per page" for N+1 analysis
 */
import { Client } from "pg";
import { logger } from "@/lib/logger";

declare global {
  var __cmQueryCount: number | undefined;
  var __cmPatched: boolean | undefined;
}

export function resetQueryCount(): void {
  globalThis.__cmQueryCount = 0;
}
export function getQueryCount(): number {
  return globalThis.__cmQueryCount ?? 0;
}

export function instrumentPg(): void {
  if (globalThis.__cmPatched) return;
  globalThis.__cmPatched = true;
  globalThis.__cmQueryCount = 0;

  const slowMs = Number(process.env.SLOW_QUERY_MS ?? 200);
  // pg's overloaded signature is not expressible here; the wrapper only forwards its arguments.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const original = Client.prototype.query as (...args: any[]) => any;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Client.prototype.query = function patchedQuery(this: Client, ...args: any[]) {
    globalThis.__cmQueryCount = (globalThis.__cmQueryCount ?? 0) + 1;
    const started = performance.now();
    const result = original.apply(this, args);
    if (result && typeof result.then === "function") {
      const finish = () => {
        const ms = performance.now() - started;
        if (ms >= slowMs) {
          const first = args[0];
          const text = typeof first === "string" ? first : (first?.text as string | undefined);
          logger.warn("slow query", { durationMs: Math.round(ms), sql: text?.slice(0, 300) });
        }
      };
      return result.then(
        (r: unknown) => {
          finish();
          return r;
        },
        (e: unknown) => {
          finish();
          throw e;
        },
      );
    }
    return result;
  } as typeof Client.prototype.query;
}
