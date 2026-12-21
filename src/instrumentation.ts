import type { Instrumentation } from "next";

/** Structured logging of every unhandled server error (rendering, actions, route handlers). */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  const error = err as Error & { digest?: string };
  console.error(
    JSON.stringify({
      ts: new Date().toISOString(),
      level: "error",
      msg: "request error",
      path: request.path,
      method: request.method,
      routePath: context.routePath,
      routeType: context.routeType,
      digest: error.digest,
      error: error.message,
    }),
  );
};
