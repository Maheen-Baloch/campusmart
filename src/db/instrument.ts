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
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Forward all pg.query overloads without changing their arguments.
  const original = Client.prototype.query as (...args: any[]) => any;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Preserve both callback and promise return types.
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
