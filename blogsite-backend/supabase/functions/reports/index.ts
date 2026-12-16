import { appendAuditEvent } from "../_shared/audit.ts";
import { authenticateRequest, requireOwner } from "../_shared/auth.ts";
import { decryptAtRest, encryptAtRest } from "../_shared/crypto.ts";
import { handleEncryptedJson, HttpError, registerDenoServe } from "../_shared/http.ts";
import { createServiceClient } from "../_shared/supabase.ts";

interface ReportSnapshotInput {
  type: string;
  paper: "a4" | "long";
  start: string;
  end: string;
  include: boolean;
  days: unknown[];
  profile: Record<string, unknown>;
  totals: { logged: number; credited: number };
  generated: string;
}

interface LetterheadBands {
  header: { data: string; width: number; height: number };
  footer: { data: string; width: number; height: number };
}

type ReportsRequest =
  | { action: "save-snapshot"; sessionToken?: string; snapshot: ReportSnapshotInput }
  | { action: "list-snapshots"; sessionToken?: string }
  | { action: "get-letterhead"; sessionToken?: string }
  | { action: "save-letterhead"; sessionToken?: string; bands: LetterheadBands }
  | { action: "delete-letterhead"; sessionToken?: string };

export async function handler(req: Request): Promise<Response> {
  return await handleEncryptedJson<ReportsRequest, unknown>(
    req,
    "reports",
    async (payload, ctx) => {
      const member = await authenticateRequest(ctx.req, payload.sessionToken);
      const admin = createServiceClient();

      if (payload.action === "save-snapshot") {
        const snapshotId = crypto.randomUUID();
        const record = {
          id: snapshotId,
          actorId: member.userId,
          actorName: member.displayName,
          actorRole: member.role,
          ...payload.snapshot,
        };
        const payloadEnc = await encryptAtRest(record, `report_snapshots:${snapshotId}`);

        const { error } = await admin.from("report_snapshots").insert({
          id: snapshotId,
          practicum_id: member.practicumId,
          actor_id: member.userId,
          payload_enc: payloadEnc,
        });

        if (error) {
          throw new HttpError("Failed to save report snapshot.", 500);
        }

        return { id: snapshotId, saved: true };
      }

      if (payload.action === "list-snapshots") {
        const { data: rows, error } = await admin
          .from("report_snapshots")
          .select("id, payload_enc, created_at")
          .eq("practicum_id", member.practicumId)
          .order("created_at", { ascending: false })
          .limit(20);

        if (error) {
          throw new HttpError("Failed to load report snapshots.", 500);
        }

        const snapshots = await Promise.all(
          (rows ?? []).map(async (row: { id: string; payload_enc: string }) =>
            await decryptAtRest(row.payload_enc, `report_snapshots:${row.id}`),
          ),
        );

        return { snapshots };
      }

      if (payload.action === "get-letterhead") {
        const { data: row } = await admin
          .from("company_profiles")
          .select("letterhead_enc")
          .eq("practicum_id", member.practicumId)
          .maybeSingle();

        if (!row?.letterhead_enc) {
          return { bands: null };
        }

        const bands = await decryptAtRest<LetterheadBands>(
          row.letterhead_enc,
          `company_profiles:${member.practicumId}:letterhead`,
        );
        return { bands };
      }

      if (payload.action === "save-letterhead") {
        requireOwner(member);
        const bands = payload.bands;
        if (
          !bands?.header?.data?.startsWith("data:image/") ||
          !bands?.footer?.data?.startsWith("data:image/")
        ) {
          throw new HttpError("Invalid letterhead image bands.", 400);
        }

        const letterheadEnc = await encryptAtRest(
          bands,
          `company_profiles:${member.practicumId}:letterhead`,
        );

        const { error } = await admin
          .from("company_profiles")
          .update({ letterhead_enc: letterheadEnc })
          .eq("practicum_id", member.practicumId);

        if (error) {
          throw new HttpError("Failed to save letterhead bands.", 500);
        }

        await appendAuditEvent({
          practicumId: member.practicumId,
          actorId: member.userId,
          actorName: member.displayName,
          action: "Updated",
          entity: "Settings",
          record: "Letterhead",
          summary: "Saved institutional letterhead bands.",
        });

        return { saved: true };
      }

      if (payload.action === "delete-letterhead") {
        requireOwner(member);
        await admin
          .from("company_profiles")
          .update({ letterhead_enc: null })
          .eq("practicum_id", member.practicumId);

        return { deleted: true };
      }

      throw new HttpError("Unsupported reports action.", 400);
    },
  );
}

registerDenoServe(handler);
