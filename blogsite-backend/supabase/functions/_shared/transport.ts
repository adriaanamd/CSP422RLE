import { resolveCorsHeaders, jsonResponse } from "./cors.ts";
import {
  decryptAesGcmBytes,
  decryptAesGcmJson,
  encryptAesGcmBytes,
  encryptAesGcmJson,
  fromBase64Url,
  parseKeyBytes,
  toArrayBuffer,
  toBase64Url,
} from "./crypto.ts";
import { getBackendEnv } from "./env.ts";

const textEncoder = new TextEncoder();
const CHANNEL_TTL_MS = 60 * 60 * 1000; // 1 hour
const CHANNEL_SEAL_AAD = "ojt-channel-seal-v1";

export interface TransportChannel {
  channelId: string;
  keyBytes: Uint8Array;
  exp: number;
}

export interface TransportEnvelope {
  v: 1;
  alg: "AES-256-GCM";
  iv: string;
  ct: string;
  aad: string;
}

interface SealedChannelPayload {
  channelId: string;
  keyB64: string;
  exp: number;
}

export class TransportError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 401, code = "TRANSPORT_INVALID") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function deriveEcdhChannelKey(
  privateKey: CryptoKey,
  peerPublicJwk: JsonWebKey,
  channelId: string,
): Promise<Uint8Array> {
  const peerKey = await crypto.subtle.importKey(
    "jwk",
    peerPublicJwk,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );

  const sharedBits = await crypto.subtle.deriveBits(
    { name: "ECDH", public: peerKey },
    privateKey,
    256,
  );

  const hkdfKey = await crypto.subtle.importKey("raw", sharedBits, "HKDF", false, ["deriveBits"]);
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: toArrayBuffer(textEncoder.encode("ojt-transport-v1")),
      info: toArrayBuffer(textEncoder.encode(channelId)),
    },
    hkdfKey,
    256,
  );

  return new Uint8Array(derivedBits);
}

export async function createTransportHandshake(clientPublicKeyJwk: JsonWebKey): Promise<{
  channelId: string;
  channelToken: string;
  serverPublicKeyJwk: JsonWebKey;
  expiresAt: string;
}> {
  if (clientPublicKeyJwk.kty !== "EC" || clientPublicKeyJwk.crv !== "P-256") {
    throw new TransportError("Client key must be an ECDH P-256 JWK.", 400, "INVALID_PUBLIC_KEY");
  }

  const channelId = crypto.randomUUID();
  const exp = Date.now() + CHANNEL_TTL_MS;
  const serverKeys = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    false,
    ["deriveBits"],
  );

  const channelKeyBytes = await deriveEcdhChannelKey(
    serverKeys.privateKey,
    clientPublicKeyJwk,
    channelId,
  );

  const serverPublicKeyJwk = await crypto.subtle.exportKey("jwk", serverKeys.publicKey);
  const sealKey = parseKeyBytes(getBackendEnv().transportSealKey);
  const sealed = await encryptAesGcmJson(
    sealKey,
    {
      channelId,
      keyB64: toBase64Url(channelKeyBytes),
      exp,
    } satisfies SealedChannelPayload,
    CHANNEL_SEAL_AAD,
  );

  return {
    channelId,
    channelToken: `${sealed.iv}.${sealed.ct}`,
    serverPublicKeyJwk,
    expiresAt: new Date(exp).toISOString(),
  };
}

export async function unsealChannel(req: Request): Promise<TransportChannel> {
  const token = req.headers.get("x-ojt-channel")?.trim();
  if (!token) {
    throw new TransportError("Missing encrypted transport channel.", 401, "CHANNEL_MISSING");
  }

  const [iv, ct] = token.split(".");
  if (!iv || !ct) {
    throw new TransportError("Invalid encrypted transport channel.", 401, "CHANNEL_INVALID");
  }

  try {
    const sealKey = parseKeyBytes(getBackendEnv().transportSealKey);
    const payload = await decryptAesGcmJson<SealedChannelPayload>(sealKey, iv, ct, CHANNEL_SEAL_AAD);
    if (!payload.exp || payload.exp <= Date.now()) {
      throw new TransportError("Encrypted transport channel expired.", 401, "CHANNEL_EXPIRED");
    }
    return {
      channelId: payload.channelId,
      keyBytes: fromBase64Url(payload.keyB64),
      exp: payload.exp,
    };
  } catch (error) {
    if (error instanceof TransportError) {
      throw error;
    }
    throw new TransportError("Unable to verify encrypted transport channel.", 401, "CHANNEL_INVALID");
  }
}

export async function unwrapTransportJson<T>(
  req: Request,
  endpoint: string,
): Promise<{ channel: TransportChannel; data: T }> {
  const channel = await unsealChannel(req);
  let envelope: TransportEnvelope;
  try {
    envelope = (await req.json()) as TransportEnvelope;
  } catch {
    throw new TransportError("Expected encrypted JSON transport envelope.", 400, "BAD_ENVELOPE");
  }

  if (
    envelope?.v !== 1 ||
    envelope?.alg !== "AES-256-GCM" ||
    typeof envelope.iv !== "string" ||
    typeof envelope.ct !== "string" ||
    typeof envelope.aad !== "string"
  ) {
    throw new TransportError("Invalid AES-256-GCM transport envelope.", 400, "BAD_ENVELOPE");
  }

  const expectedPrefix = `${channel.channelId}:${endpoint}:req`;
  if (envelope.aad !== expectedPrefix) {
    throw new TransportError("Transport AAD mismatch.", 403, "AAD_MISMATCH");
  }

  try {
    const data = await decryptAesGcmJson<T>(
      channel.keyBytes,
      envelope.iv,
      envelope.ct,
      envelope.aad,
    );
    return { channel, data };
  } catch {
    throw new TransportError("Failed to decrypt AES-256-GCM request payload.", 400, "DECRYPT_FAILED");
  }
}

export async function unwrapTransportBinary(
  req: Request,
  endpoint: string,
): Promise<{ channel: TransportChannel; bytes: Uint8Array }> {
  const channel = await unsealChannel(req);
  const enc = req.headers.get("x-ojt-enc");
  const ivB64 = req.headers.get("x-ojt-iv");
  const aad = req.headers.get("x-ojt-aad");

  if (enc !== "AES-256-GCM" || !ivB64 || !aad) {
    throw new TransportError("Missing AES-256-GCM binary transport headers.", 400, "BAD_ENVELOPE");
  }

  const expectedAad = `${channel.channelId}:${endpoint}:req`;
  if (aad !== expectedAad) {
    throw new TransportError("Binary transport AAD mismatch.", 403, "AAD_MISMATCH");
  }

  const encryptedBytes = new Uint8Array(await req.arrayBuffer());
  const bytes = await decryptAesGcmBytes(channel.keyBytes, fromBase64Url(ivB64), encryptedBytes, aad);
  return { channel, bytes };
}

export async function wrapTransportJson(
  req: Request,
  channel: TransportChannel,
  endpoint: string,
  payload: unknown,
  status = 200,
): Promise<Response> {
  const aad = `${channel.channelId}:${endpoint}:res`;
  const { iv, ct } = await encryptAesGcmJson(channel.keyBytes, payload, aad);
  return jsonResponse(
    req,
    {
      v: 1,
      alg: "AES-256-GCM",
      iv,
      ct,
      aad,
    } satisfies TransportEnvelope,
    status,
  );
}

export async function wrapTransportBinary(
  req: Request,
  channel: TransportChannel,
  endpoint: string,
  bytes: Uint8Array,
  status = 200,
): Promise<Response> {
  const aad = `${channel.channelId}:${endpoint}:res`;
  const { iv, ct } = await encryptAesGcmBytes(channel.keyBytes, bytes, aad);
  return new Response(toArrayBuffer(ct), {
    status,
    headers: {
      ...resolveCorsHeaders(req),
      "Content-Type": "application/octet-stream",
      "Cache-Control": "no-store",
      "x-ojt-enc": "AES-256-GCM",
      "x-ojt-iv": toBase64Url(iv),
      "x-ojt-aad": aad,
    },
  });
}
