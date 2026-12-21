/** Consistent JSON error shape for every Route Handler: { error: { code, message, details? } } */
export type ApiErrorBody = { error: { code: string; message: string; details?: unknown } };

export function jsonError(status: number, code: string, message: string, details?: unknown, headers?: HeadersInit): Response {
  const body: ApiErrorBody = { error: { code, message, ...(details !== undefined ? { details } : {}) } };
  return Response.json(body, { status, headers });
}

export const errors = {
  badRequest: (message: string, details?: unknown) => jsonError(400, "bad_request", message, details),
  unauthorized: (message = "Authentication required") =>
    jsonError(401, "unauthorized", message, undefined, { "WWW-Authenticate": "Bearer" }),
  forbidden: (message = "You do not have access to this resource") => jsonError(403, "forbidden", message),
  notFound: (message = "Not found") => jsonError(404, "not_found", message),
  conflict: (message: string) => jsonError(409, "conflict", message),
  server: (message = "Internal server error") => jsonError(500, "internal_error", message),
};

export const NO_STORE = { "Cache-Control": "no-store, max-age=0" } as const;
