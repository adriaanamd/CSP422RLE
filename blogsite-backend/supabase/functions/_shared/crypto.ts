import { getBackendEnv } from "./env.ts";

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();
const ENVELOPE_VERSION = "v1";

export function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function parseKeyBytes(secret: string): Uint8Array {
  const trimmed = secret.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    const bytes = new Uint8Array(32);
    for (let i = 0; i < 32; i += 1) {
      bytes[i] = Number.parseInt(trimmed.slice(i * 2, i * 2 + 2), 16);
    }
    return bytes;
  }
  const decoded = fromBase64Url(trimmed);
  if (decoded.length !== 32) {
    throw new Error("Key must decode to exactly 32 bytes (256 bits).");
  }
  return decoded;
}

export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export async function importAesGcmKey(rawKey: Uint8Array, usages: KeyUsage[]): Promise<CryptoKey> {
  return await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(rawKey),
    { name: "AES-GCM", length: 256 },
    false,
    usages,
  );
}

export async function encryptAesGcmJson(
  rawKey: Uint8Array,
  payload: unknown,
  aad?: string,
): Promise<{ iv: string; ct: string }> {
  const key = await importAesGcmKey(rawKey, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = textEncoder.encode(JSON.stringify(payload));
  const encrypted = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(iv),
      tagLength: 128,
      ...(aad ? { additionalData: toArrayBuffer(textEncoder.encode(aad)) } : {}),
    },
    key,
    toArrayBuffer(plaintext),
  );
  return {
    iv: toBase64Url(iv),
    ct: toBase64Url(new Uint8Array(encrypted)),
  };
}

export async function decryptAesGcmJson<T>(
  rawKey: Uint8Array,
  ivB64: string,
  ctB64: string,
  aad?: string,
): Promise<T> {
  const key = await importAesGcmKey(rawKey, ["decrypt"]);
  const iv = fromBase64Url(ivB64);
  if (iv.length !== 12) {
    throw new Error("Invalid AES-256-GCM IV length.");
  }
  const ct = fromBase64Url(ctB64);
  const decrypted = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(iv),
      tagLength: 128,
      ...(aad ? { additionalData: toArrayBuffer(textEncoder.encode(aad)) } : {}),
    },
    key,
    toArrayBuffer(ct),
  );
  return JSON.parse(textDecoder.decode(decrypted)) as T;
}

export async function encryptAtRest(payload: unknown, aad: string): Promise<string> {
  const rawKey = parseKeyBytes(getBackendEnv().dataEncryptionKey);
  const { iv, ct } = await encryptAesGcmJson(rawKey, payload, aad);
  return `${ENVELOPE_VERSION}.${iv}.${ct}`;
}

export async function decryptAtRest<T>(ciphertext: string, aad: string): Promise<T> {
  const [version, iv, ct] = ciphertext.split(".");
  if (version !== ENVELOPE_VERSION || !iv || !ct) {
    throw new Error("Malformed AES-256-GCM at-rest ciphertext.");
  }
  const rawKey = parseKeyBytes(getBackendEnv().dataEncryptionKey);
  return await decryptAesGcmJson<T>(rawKey, iv, ct, aad);
}

export async function hmacBlindIndex(value: string): Promise<string> {
  const keyBytes = parseKeyBytes(getBackendEnv().blindIndexKey);
  const key = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(keyBytes),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    toArrayBuffer(textEncoder.encode(value.trim())),
  );
  return Array.from(new Uint8Array(signature), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sha256Hex(input: string | Uint8Array): Promise<string> {
  const data = typeof input === "string" ? textEncoder.encode(input) : input;
  const digest = await crypto.subtle.digest("SHA-256", toArrayBuffer(data));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

const BINARY_MAGIC = new Uint8Array([0x4f, 0x4a, 0x54, 0x31]); // "OJT1"
const PBKDF2_ITERATIONS = 310_000;

export async function encryptAesGcmBytes(
  rawKey: Uint8Array,
  plaintext: Uint8Array,
  aad?: string,
): Promise<{ iv: Uint8Array; ct: Uint8Array }> {
  const key = await importAesGcmKey(rawKey, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(iv),
      tagLength: 128,
      ...(aad ? { additionalData: toArrayBuffer(textEncoder.encode(aad)) } : {}),
    },
    key,
    toArrayBuffer(plaintext),
  );
  return { iv, ct: new Uint8Array(encrypted) };
}

export async function decryptAesGcmBytes(
  rawKey: Uint8Array,
  iv: Uint8Array,
  ct: Uint8Array,
  aad?: string,
): Promise<Uint8Array> {
  if (iv.length !== 12) {
    throw new Error("Invalid AES-256-GCM IV length.");
  }
  const key = await importAesGcmKey(rawKey, ["decrypt"]);
  const decrypted = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(iv),
      tagLength: 128,
      ...(aad ? { additionalData: toArrayBuffer(textEncoder.encode(aad)) } : {}),
    },
    key,
    toArrayBuffer(ct),
  );
  return new Uint8Array(decrypted);
}

export async function encryptBinaryAtRest(
  plaintext: Uint8Array,
  aad: string,
): Promise<Uint8Array> {
  const rawKey = parseKeyBytes(getBackendEnv().dataEncryptionKey);
  const { iv, ct } = await encryptAesGcmBytes(rawKey, plaintext, aad);
  const out = new Uint8Array(BINARY_MAGIC.length + iv.length + ct.length);
  out.set(BINARY_MAGIC, 0);
  out.set(iv, BINARY_MAGIC.length);
  out.set(ct, BINARY_MAGIC.length + iv.length);
  return out;
}

export async function decryptBinaryAtRest(
  payload: Uint8Array,
  aad: string,
): Promise<Uint8Array> {
  if (payload.length < 4 + 12 + 16) {
    throw new Error("Encrypted binary payload is truncated.");
  }
  for (let i = 0; i < 4; i += 1) {
    if (payload[i] !== BINARY_MAGIC[i]) {
      throw new Error("Invalid binary encryption envelope header.");
    }
  }
  const iv = payload.subarray(4, 16);
  const ct = payload.subarray(16);
  const rawKey = parseKeyBytes(getBackendEnv().dataEncryptionKey);
  return await decryptAesGcmBytes(rawKey, iv, ct, aad);
}

export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(textEncoder.encode(password)),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: toArrayBuffer(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    256,
  );
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(new Uint8Array(derived))}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [alg, iterStr, saltB64, hashB64] = stored.split("$");
  if (alg !== "pbkdf2_sha256" || !iterStr || !saltB64 || !hashB64) {
    return false;
  }
  const iterations = Number.parseInt(iterStr, 10);
  if (!Number.isFinite(iterations) || iterations < 100_000) {
    return false;
  }
  const salt = fromBase64Url(saltB64);
  const expected = fromBase64Url(hashB64);
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(textEncoder.encode(password)),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: toArrayBuffer(salt),
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    expected.length * 8,
  );
  return constantTimeEqual(new Uint8Array(derived), expected);
}
