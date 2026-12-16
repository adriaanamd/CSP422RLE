import { AuthError } from "./auth.ts";
import { handleCorsPreflight, jsonResponse } from "./cors.ts";
import { RateLimitError } from "./rate-limit.ts";
import {
  TransportError,
  unwrapTransportJson,
  wrapTransportJson,
  type TransportChannel,
} from "./transport.ts";
import { ValidationError } from "./validation.ts";

export class HttpError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function resolveErrorStatus(error: unknown): { status: number; message: string; code?: string } {
  if (error instanceof TransportError) {
    return { status: error.status, message: error.message, code: error.code };
  }
  if (error instanceof AuthError || error instanceof ValidationError || error instanceof RateLimitError || error instanceof HttpError) {
    return { status: error.status, message: error.message };
  }
  if (error instanceof Error) {
    return { status: 400, message: error.message };
  }
  return { status: 500, message: "Unexpected server error." };
}

export function registerDenoServe(handler: (req: Request) => Promise<Response>): void {
  const host = globalThis as { Deno?: { serve?: (fn: (req: Request) => Promise<Response>) => void } };
  if (typeof host.Deno?.serve === "function") {
    host.Deno.serve(handler);
  }
}

export async function handleEncryptedJson<TReq, TRes>(
  req: Request,
  endpoint: string,
  fn: (payload: TReq, ctx: { req: Request; channel: TransportChannel }) => Promise<TRes>,
): Promise<Response> {
  const preflight = handleCorsPreflight(req);
  if (preflight) {
    return preflight;
  }

  if (req.method !== "POST") {
    return jsonResponse(req, { error: "Method not allowed." }, 405);
  }

  let channel: TransportChannel | undefined;
  try {
    const unwrapped = await unwrapTransportJson<TReq>(req, endpoint);
    channel = unwrapped.channel;
    const result = await fn(unwrapped.data, { req, channel });
    return await wrapTransportJson(req, channel, endpoint, result, 200);
  } catch (error) {
    const resolved = resolveErrorStatus(error);
    if (channel) {
      return await wrapTransportJson(
        req,
        channel,
        endpoint,
        { error: resolved.message },
        resolved.status,
      );
    }
    return jsonResponse(
      req,
      {
        error: resolved.message,
        ...(resolved.code ? { code: resolved.code } : {}),
      },
      resolved.status,
    );
  }
}
