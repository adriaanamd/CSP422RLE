import type { Evidence } from "../types/domain";
import { backendApi } from "./api";
import { base64UrlToBytes, bytesToBase64Url } from "./transport";

export const MAX_IMAGE = 2_000_000;
export const allowedImages = ["image/jpeg", "image/png", "image/webp"];

export interface EvidenceStorage {
  save(blob: Blob, reported: string, revision?: number): Promise<Evidence>;
  get(key: string): Promise<Blob | undefined>;
  remove(key: string): Promise<void>;
}

async function checksum(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);

  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join(
    "",
  );
}

export const evidenceStorage: EvidenceStorage = {
  async save(blob, reported, revision = 1) {
    if (blob.size > MAX_IMAGE || !allowedImages.includes(blob.type)) {
      throw Error("Invalid compressed evidence.");
    }

    const bytes = new Uint8Array(await blob.arrayBuffer());
    const hash = await checksum(blob);

    return await backendApi.evidence.upload({
      bytesBase64: bytesToBase64Url(bytes),
      mime: blob.type,
      reported,
      revision,
      checksum: hash,
    });
  },

  async get(key) {
    if (!key) {
      return undefined;
    }
    const { bytesBase64, mime } = await backendApi.evidence.download(key);
    const bytes = base64UrlToBytes(bytesBase64);
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    return new Blob([copy.buffer], { type: mime });
  },

  async remove(key) {
    if (!key) {
      return;
    }
    await backendApi.evidence.cleanupOrphan(key);
  },
};
