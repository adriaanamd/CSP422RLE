import { authenticateRequest, requireOwner } from "../_shared/auth.ts";
import {
  decryptBinaryAtRest,
  encryptBinaryAtRest,
  fromBase64Url,
  sha256Hex,
  toArrayBuffer,
  toBase64Url,
} from "../_shared/crypto.ts";
import { handleEncryptedJson, HttpError, registerDenoServe } from "../_shared/http.ts";
import { createServiceClient } from "../_shared/supabase.ts";
import {
  detectImageMime,
  MAX_EVIDENCE_BYTES,
  validateEvidenceBytes,
} from "../_shared/validation.ts";

type EvidenceRequest =
  | {
      action: "upload";
      sessionToken?: string;
      bytesBase64: string;
      mime?: string;
      reported: string;
      revision?: number;
      checksum?: string;
    }
  | {
      action: "download";
      sessionToken?: string;
      key: string;
    }
  | {
      action: "cleanup-orphan";
      sessionToken?: string;
      key: string;
    };

export async function handler(req: Request): Promise<Response> {
  return await handleEncryptedJson<EvidenceRequest, unknown>(
    req,
    "evidence",
    async (payload, ctx) => {
      const member = await authenticateRequest(ctx.req, payload.sessionToken);
      const admin = createServiceClient();

      if (payload.action === "upload") {
        requireOwner(member);
        if (!payload.bytesBase64) {
          throw new HttpError("Evidence payload is empty.", 400);
        }

        const rawBytes = fromBase64Url(payload.bytesBase64);
        const detectedMime = validateEvidenceBytes(rawBytes, payload.mime, MAX_EVIDENCE_BYTES);
        const checksum = await sha256Hex(rawBytes);
        if (payload.checksum && payload.checksum !== checksum) {
          throw new HttpError("Evidence checksum verification failed.", 400);
        }

        const objectKey = `${member.practicumId}/${crypto.randomUUID()}.enc`;
        const encryptedBlob = await encryptBinaryAtRest(rawBytes, `clock-evidence:${objectKey}`);

        const { error: uploadError } = await admin.storage
          .from("clock-evidence")
          .upload(objectKey, toArrayBuffer(encryptedBlob), {
            contentType: "application/octet-stream",
            upsert: false,
          });

        if (uploadError) {
          throw new HttpError(`Failed to store encrypted evidence: ${uploadError.message}`, 500);
        }

        return {
          key: objectKey,
          bytes: rawBytes.length,
          mime: detectedMime,
          checksum,
          reported: payload.reported,
          received: new Date().toISOString(),
          revision: payload.revision ?? 1,
        };
      }

      if (payload.action === "download") {
        if (!payload.key || !payload.key.startsWith(`${member.practicumId}/`)) {
          throw new HttpError("Forbidden evidence access.", 403);
        }

        const { data: blob, error: downloadError } = await admin.storage
          .from("clock-evidence")
          .download(payload.key);

        if (downloadError || !blob) {
          throw new HttpError("Evidence object not found.", 404);
        }

        const encryptedBytes = new Uint8Array(await blob.arrayBuffer());
        const plainBytes = await decryptBinaryAtRest(
          encryptedBytes,
          `clock-evidence:${payload.key}`,
        );
        const mime = detectImageMime(plainBytes) ?? "image/jpeg";

        return {
          bytesBase64: toBase64Url(plainBytes),
          mime,
          bytes: plainBytes.length,
        };
      }

      if (payload.action === "cleanup-orphan") {
        requireOwner(member);
        if (!payload.key || !payload.key.startsWith(`${member.practicumId}/`)) {
          throw new HttpError("Forbidden evidence reference.", 403);
        }

        const { data: referenced } = await admin
          .from("clock_evidence")
          .select("id")
          .eq("object_key", payload.key)
          .maybeSingle();

        if (referenced) {
          return { removed: false };
        }

        await admin.storage.from("clock-evidence").remove([payload.key]);
        return { removed: true };
      }

      throw new HttpError("Unsupported evidence action.", 400);
    },
  );
}

registerDenoServe(handler);
