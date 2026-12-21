/**
 * Minimal structured (JSON-lines) logger. One line per event so it can be shipped to any
 * log platform (Vercel, Datadog, Loki...) and queried by field.
 */
type Level = "debug" | "info" | "warn" | "error";
const order: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

function threshold(): number {
  const l = (process.env.LOG_LEVEL ?? "info") as Level;
  return order[l] ?? order.info;
}

export function log(level: Level, msg: string, fields: Record<string, unknown> = {}): void {
  if (order[level] < threshold()) return;
  const line = JSON.stringify({ ts: new Date().toISOString(), level, msg, ...fields });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const logger = {
  debug: (m: string, f?: Record<string, unknown>) => log("debug", m, f),
  info: (m: string, f?: Record<string, unknown>) => log("info", m, f),
  warn: (m: string, f?: Record<string, unknown>) => log("warn", m, f),
  error: (m: string, f?: Record<string, unknown>) => log("error", m, f),
};

/** Runs `fn`, logging its duration. Use around route handlers and server actions. */
export async function timed<T>(name: string, fn: () => Promise<T>, fields: Record<string, unknown> = {}): Promise<T> {
  const start = performance.now();
  try {
    const result = await fn();
    logger.info(name, { ...fields, durationMs: Math.round(performance.now() - start) });
    return result;
  } catch (err) {
    // redirect()/notFound() are thrown control-flow signals, not failures.
    const digest = (err as { digest?: string } | null)?.digest ?? "";
    const level = digest.startsWith("NEXT_") ? "info" : "error";
    log(level, name, {
      ...fields,
      durationMs: Math.round(performance.now() - start),
      error: level === "error" ? String((err as Error)?.message ?? err) : digest,
    });
    throw err;
  }
}
