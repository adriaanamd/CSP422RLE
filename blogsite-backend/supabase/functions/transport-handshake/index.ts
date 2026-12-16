import { handleCorsPreflight, jsonResponse } from "../_shared/cors.ts";
import { registerDenoServe, resolveErrorStatus } from "../_shared/http.ts";
import { createTransportHandshake } from "../_shared/transport.ts";

export async function handler(req: Request): Promise<Response> {
  const preflight = handleCorsPreflight(req);
  if (preflight) {
    return preflight;
  }

  if (req.method !== "POST") {
    return jsonResponse(req, { error: "Method not allowed." }, 405);
  }

  try {
    const body = (await req.json()) as { clientPublicKeyJwk?: JsonWebKey };
    if (!body?.clientPublicKeyJwk) {
      return jsonResponse(req, { error: "clientPublicKeyJwk is required." }, 400);
    }
    const handshake = await createTransportHandshake(body.clientPublicKeyJwk);
    return jsonResponse(req, handshake, 200);
  } catch (error) {
    const resolved = resolveErrorStatus(error);
    return jsonResponse(req, { error: resolved.message }, resolved.status);
  }
}

registerDenoServe(handler);
