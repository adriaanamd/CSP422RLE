const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export interface EncryptedEnvelope {
  v: 1;
  alg: "AES-256-GCM";
  iv: string;
  ct: string;
  aad: string;
}

interface ActiveChannel {
  channelId: string;
  channelToken: string;
  aesKey: CryptoKey;
  expiresAtMs: number;
}

let activeChannel: ActiveChannel | null = null;
let handshakePromise: Promise<ActiveChannel> | null = null;

function getEdgeConfig(): { baseUrl: string; apiKey?: string } {
  const envUrl = import.meta.env.VITE_EDGE_FUNCTIONS_URL?.trim();
  const supabaseUrl =
    import.meta.env.VITE_SUPABASE_URL?.trim() || import.meta.env.VITE_SUPABASE_PROJECT_URL?.trim();
  const baseUrl = (
    envUrl || (supabaseUrl ? `${supabaseUrl.replace(/\/$/, "")}/functions/v1` : "/functions/v1")
  ).replace(/\/$/, "");
  const apiKey =
    import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ||
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    undefined;
  return { baseUrl, apiKey };
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function base64UrlToBytes(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function buildGatewayHeaders(apiKey?: string): Record<string, string> {
  if (!apiKey) {
    return {};
  }
  const headers: Record<string, string> = { apikey: apiKey };
  if (apiKey.split(".").length === 3) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  return headers;
}

async function performHandshake(): Promise<ActiveChannel> {
  const { baseUrl, apiKey } = getEdgeConfig();
  const clientKeys = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, [
    "deriveBits",
  ]);
  const clientPublicKeyJwk = await crypto.subtle.exportKey("jwk", clientKeys.publicKey);

  const response = await fetch(`${baseUrl}/transport-handshake`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...buildGatewayHeaders(apiKey),
    },
    body: JSON.stringify({ clientPublicKeyJwk }),
  });

  if (!response.ok) {
    throw Error("Unable to establish encrypted transport channel.");
  }

  const data = (await response.json()) as {
    channelId: string;
    channelToken: string;
    serverPublicKeyJwk: JsonWebKey;
    expiresAt: string;
  };

  const serverPub = await crypto.subtle.importKey(
    "jwk",
    data.serverPublicKeyJwk,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );

  const sharedBits = await crypto.subtle.deriveBits(
    { name: "ECDH", public: serverPub },
    clientKeys.privateKey,
    256,
  );

  const hkdfKey = await crypto.subtle.importKey("raw", sharedBits, "HKDF", false, ["deriveKey"]);
  const aesKey = await crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: toArrayBuffer(textEncoder.encode("ojt-transport-v1")),
      info: toArrayBuffer(textEncoder.encode(data.channelId)),
    },
    hkdfKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );

  const channel: ActiveChannel = {
    channelId: data.channelId,
    channelToken: data.channelToken,
    aesKey,
    expiresAtMs: Date.parse(data.expiresAt) - 30_000,
  };
  activeChannel = channel;
  return channel;
}

async function ensureChannel(): Promise<ActiveChannel> {
  if (activeChannel && activeChannel.expiresAtMs > Date.now()) {
    return activeChannel;
  }
  if (!handshakePromise) {
    handshakePromise = performHandshake().finally(() => {
      handshakePromise = null;
    });
  }
  return handshakePromise;
}

async function encryptPayload(
  channel: ActiveChannel,
  endpoint: string,
  payload: unknown,
): Promise<EncryptedEnvelope> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aad = `${channel.channelId}:${endpoint}:req`;
  const plaintext = textEncoder.encode(JSON.stringify(payload));
  const encrypted = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(iv),
      tagLength: 128,
      additionalData: toArrayBuffer(textEncoder.encode(aad)),
    },
    channel.aesKey,
    toArrayBuffer(plaintext),
  );

  return {
    v: 1,
    alg: "AES-256-GCM",
    iv: bytesToBase64Url(iv),
    ct: bytesToBase64Url(new Uint8Array(encrypted)),
    aad,
  };
}

async function decryptPayload<T>(
  channel: ActiveChannel,
  endpoint: string,
  envelope: EncryptedEnvelope,
): Promise<T> {
  const expectedAad = `${channel.channelId}:${endpoint}:res`;
  if (envelope.v !== 1 || envelope.alg !== "AES-256-GCM" || envelope.aad !== expectedAad) {
    throw Error("Invalid AES-256-GCM server response.");
  }
  const iv = base64UrlToBytes(envelope.iv);
  const ct = base64UrlToBytes(envelope.ct);
  const decrypted = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(iv),
      tagLength: 128,
      additionalData: toArrayBuffer(textEncoder.encode(expectedAad)),
    },
    channel.aesKey,
    toArrayBuffer(ct),
  );
  return JSON.parse(textDecoder.decode(decrypted)) as T;
}

export async function callEdge<TReq, TRes>(
  endpoint: string,
  payload: TReq,
  retryOnExpired = true,
): Promise<TRes> {
  const channel = await ensureChannel();
  const { baseUrl, apiKey } = getEdgeConfig();
  const envelope = await encryptPayload(channel, endpoint, payload);

  const response = await fetch(`${baseUrl}/${endpoint}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-ojt-channel": channel.channelToken,
      ...buildGatewayHeaders(apiKey),
    },
    body: JSON.stringify(envelope),
  });

  const rawBody = (await response.json()) as EncryptedEnvelope | { error?: string; code?: string };

  if ("code" in rawBody && rawBody.code && retryOnExpired) {
    activeChannel = null;
    return callEdge<TReq, TRes>(endpoint, payload, false);
  }

  if ("alg" in rawBody && rawBody.alg === "AES-256-GCM") {
    const decoded = await decryptPayload<TRes & { error?: string }>(channel, endpoint, rawBody);
    if (!response.ok) {
      throw Error(decoded.error || "Request failed.");
    }
    return decoded;
  }

  throw Error(("error" in rawBody && rawBody.error) || "Encrypted transport error.");
}
