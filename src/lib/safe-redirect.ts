/**
 * Open-redirect protection for the `next` query parameter after login.
 * Only same-site relative paths are allowed: must start with a single "/" and must not be
 * protocol-relative ("//evil.com"), contain backslashes (browsers treat "\" like "/"),
 * control characters, or a scheme.
 */
export function safeRedirectPath(next: string | null | undefined, fallback = "/"): string {
  if (!next || typeof next !== "string") return fallback;
  if (next.length > 512) return fallback;
  let decoded = next;
  try {
    decoded = decodeURIComponent(next);
  } catch {
    return fallback;
  }
  for (const candidate of [next, decoded]) {
    if (!candidate.startsWith("/")) return fallback;
    if (candidate.startsWith("//")) return fallback;
    if (candidate.includes("\\")) return fallback;
    if (/[\u0000-\u001f\u007f]/.test(candidate)) return fallback;
    if (/^\/[a-z][a-z0-9+.-]*:/i.test(candidate)) return fallback;
  }
  // Never bounce back to the auth pages.
  if (/^\/(login|register)(\/|\?|$)/.test(next)) return fallback;
  return next;
}
