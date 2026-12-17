import { getBackendEnv } from "./env.ts";

const BASE_CORS_HEADERS = {
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-ojt-channel, x-ojt-session, x-ojt-aad, x-ojt-iv, x-ojt-enc",
  "Access-Control-Expose-Headers": "x-ojt-iv, x-ojt-enc, x-ojt-aad",
  "Access-Control-Max-Age": "86400",
  Vary: "Origin",
} as const;

function matchesOriginPattern(origin: string, pattern: string): boolean {
  if (pattern === "*" || pattern === origin) {
    return true;
  }
  if (!pattern.includes("*")) {
    return false;
  }
  const escaped = pattern
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, "[a-zA-Z0-9-]+");
  return new RegExp(`^${escaped}$`).test(origin);
}

export function resolveCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin");
  let allowedOrigins: string[] = [];

  try {
    allowedOrigins = getBackendEnv().allowedOrigins;
  } catch {
    allowedOrigins = ["http://localhost:8443", "http://localhost:4173"];
  }

  const allowOrigin =
    origin && allowedOrigins.some((pattern) => matchesOriginPattern(origin, pattern))
      ? origin
      : allowedOrigins[0] ?? "http://localhost:8443";

  return {
    ...BASE_CORS_HEADERS,
    "Access-Control-Allow-Origin": allowOrigin,
  };
}

export function handleCorsPreflight(req: Request): Response | null {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: resolveCorsHeaders(req),
    });
  }
  return null;
}

export function jsonResponse(
  req: Request,
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...resolveCorsHeaders(req),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}
