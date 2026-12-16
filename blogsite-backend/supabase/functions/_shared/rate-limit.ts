import { hmacBlindIndex } from "./crypto.ts";
import { createServiceClient } from "./supabase.ts";

export class RateLimitError extends Error {
  status = 429;
}

export async function getCallerKeyHash(req: Request, action: string): Promise<string> {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const cfIp = req.headers.get("cf-connecting-ip")?.trim();
  const realIp = req.headers.get("x-real-ip")?.trim();
  const clientTag = forwarded || cfIp || realIp || "unknown-client";
  return await hmacBlindIndex(`rl:${action}:${clientTag}`);
}

export async function getVisitorHash(req: Request, visitorId?: string): Promise<string> {
  if (visitorId && visitorId.trim().length >= 8) {
    return await hmacBlindIndex(`visitor:${visitorId.trim()}`);
  }
  return await getCallerKeyHash(req, "public-visitor");
}

export async function enforceRateLimit(
  req: Request,
  action: string,
  windowSeconds: number,
  maxHits: number,
): Promise<void> {
  const bucketHash = await getCallerKeyHash(req, action);
  const admin = createServiceClient();
  const { data, error } = await admin.rpc("increment_rate_limit", {
    p_bucket_hash: bucketHash,
    p_window_seconds: windowSeconds,
    p_max_hits: maxHits,
  });

  if (error) {
    throw new Error(`Rate limit check failed: ${error.message}`);
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (row && row.allowed === false) {
    throw new RateLimitError("Too many requests. Please wait a moment and try again.");
  }
}
