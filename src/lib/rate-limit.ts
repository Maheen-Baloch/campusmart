/**
 * Fixed-window, in-memory rate limiter (used for login attempts).
 * Limitation (documented in the report): state is per server instance, so with several
 * instances the effective limit is multiplied. A Redis-backed limiter is the stretch goal.
 */
type Entry = { count: number; resetAt: number };

export class RateLimiter {
  private hits = new Map<string, Entry>();
  constructor(
    private readonly max: number,
    private readonly windowMs: number,
  ) {}

  /** Records an attempt. Returns whether it is allowed and how long until the window resets. */
  hit(key: string, now: number = Date.now()): { allowed: boolean; retryAfterSec: number; remaining: number } {
    if (this.hits.size > 5000) this.sweep(now);
    const entry = this.hits.get(key);
    if (!entry || entry.resetAt <= now) {
      this.hits.set(key, { count: 1, resetAt: now + this.windowMs });
      return { allowed: true, retryAfterSec: 0, remaining: this.max - 1 };
    }
    entry.count += 1;
    const retryAfterSec = Math.ceil((entry.resetAt - now) / 1000);
    return { allowed: entry.count <= this.max, retryAfterSec, remaining: Math.max(0, this.max - entry.count) };
  }

  reset(key: string): void {
    this.hits.delete(key);
  }

  private sweep(now: number): void {
    for (const [k, v] of this.hits) if (v.resetAt <= now) this.hits.delete(k);
  }
}

const g = globalThis as unknown as { __cmLoginLimiter?: RateLimiter };
/** 5 failed logins per 15 minutes per (ip + email). */
export const loginLimiter = (g.__cmLoginLimiter ??= new RateLimiter(5, 15 * 60 * 1000));
