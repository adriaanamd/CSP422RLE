import { prepareAuditRow } from "../_shared/audit.ts";
import { authenticateRequest, requireOwner } from "../_shared/auth.ts";
import { decryptAtRest, encryptAtRest, hmacBlindIndex } from "../_shared/crypto.ts";
import { handleEncryptedJson, HttpError, registerDenoServe } from "../_shared/http.ts";
import { createServiceClient } from "../_shared/supabase.ts";
import {
  creditLimitForDay,
  manilaDateKey,
  sanitizeText,
  validateAttendanceDay,
  type AttendanceDayPayload,
  type EvidenceRecord,
  type PracticumProfilePayload,
} from "../_shared/validation.ts";

type AttendanceRequest =
  | {
      action: "clock-in";
      sessionToken?: string;
      reportedAt?: string;
      inImage: EvidenceRecord;
    }
  | {
      action: "clock-out";
      sessionToken?: string;
      dayId: string;
      expectedVersion: number;
      outAt: string;
      noon: boolean;
      breakMinutes: number;
      other: number;
      outImage: EvidenceRecord;
    }
  | {
      action: "correct";
      sessionToken?: string;
      dayId: string;
      expectedVersion: number;
      inAt: string;
      outAt: string;
      incomplete: boolean;
      noon: boolean | null;
      breakMinutes: number;
      other: number;
      reason: string;
      inImage?: EvidenceRecord;
      outImage?: EvidenceRecord;
    }
  | {
      action: "reconcile";
      sessionToken?: string;
      dayId: string;
      expectedVersion: number;
      credited: number;
      reference: string;
    };

async function loadPracticumDays(practicumId: string) {
  const admin = createServiceClient();
  const { data: rows, error } = await admin
    .from("attendance_days")
    .select("id, payload_enc, version")
    .eq("practicum_id", practicumId);

  if (error) {
    throw new HttpError("Failed to load attendance records.", 500);
  }

  const days = await Promise.all(
    (rows ?? []).map(async (row: { id: string; payload_enc: string; version: number }) => {
      const dec = await decryptAtRest<AttendanceDayPayload>(
        row.payload_enc,
        `attendance_days:${row.id}`,
      );
      return { ...dec, id: row.id, version: row.version };
    }),
  );

  return days;
}

async function verifyEvidenceUploaded(practicumId: string, evidence?: EvidenceRecord) {
  if (!evidence?.key || !evidence.checksum || !evidence.mime || !evidence.bytes) {
    throw new HttpError("Valid clock evidence is required before confirming.", 400);
  }
  const admin = createServiceClient();
  const expectedPrefix = `${practicumId}/`;
  if (!evidence.key.startsWith(expectedPrefix)) {
    throw new HttpError("Invalid evidence storage reference.", 403);
  }
  const folder = evidence.key.slice(0, evidence.key.lastIndexOf("/"));
  const filename = evidence.key.slice(evidence.key.lastIndexOf("/") + 1);
  const { data: files, error } = await admin.storage.from("clock-evidence").list(folder, {
    search: filename,
  });
  if (error || !files?.some((f: { name: string }) => f.name === filename)) {
    throw new HttpError("Clock evidence upload was not completed. Please upload again.", 400);
  }
}

async function buildEvidenceRowJson(
  practicumId: string,
  dayId: string,
  eventType: "in" | "out",
  evidence: EvidenceRecord,
) {
  const id = crypto.randomUUID();
  const payloadEnc = await encryptAtRest(
    { ...evidence, eventType },
    `clock_evidence:${dayId}:${eventType}:${evidence.revision}`,
  );
  return {
    id,
    event_type: eventType,
    object_key: evidence.key,
    checksum_sha256: evidence.checksum,
    revision: evidence.revision,
    payload_enc: payloadEnc,
  };
}

export async function handler(req: Request): Promise<Response> {
  return await handleEncryptedJson<AttendanceRequest, unknown>(
    req,
    "attendance",
    async (payload, ctx) => {
      const member = await authenticateRequest(ctx.req, payload.sessionToken);
      requireOwner(member);
      const admin = createServiceClient();
      const existingDays = await loadPracticumDays(member.practicumId);

      if (payload.action === "clock-in") {
        await verifyEvidenceUploaded(member.practicumId, payload.inImage);
        const nowIso = new Date().toISOString();
        const dayId = crypto.randomUUID();
        const workDate = manilaDateKey(new Date(nowIso));
        const nextDay: AttendanceDayPayload = {
          id: dayId,
          date: workDate,
          inAt: nowIso,
          outAt: "",
          noon: null,
          breakMinutes: 0,
          other: 0,
          credited: 0,
          status: "Clocked in",
          reference: "",
          inImage: { ...payload.inImage, received: nowIso, revision: 1 },
        };

        validateAttendanceDay(nextDay, existingDays);

        const workDateHash = await hmacBlindIndex(`work_date:${member.practicumId}:${workDate}`);
        const dayEnc = await encryptAtRest(nextDay, `attendance_days:${dayId}`);
        const evidenceJson = await buildEvidenceRowJson(
          member.practicumId,
          dayId,
          "in",
          nextDay.inImage!,
        );
        const audit = await prepareAuditRow({
          practicumId: member.practicumId,
          actorId: member.userId,
          actorName: member.displayName,
          action: "Time In",
          entity: "Attendance",
          record: nextDay.date,
          summary: "Recorded time in with verified clock evidence.",
          after: nextDay,
        });

        const { data: version, error } = await admin.rpc("finalize_attendance_atomic", {
          p_day_id: dayId,
          p_practicum_id: member.practicumId,
          p_work_date_hash: workDateHash,
          p_payload_enc: dayEnc,
          p_expected_version: null,
          p_actor_id: member.userId,
          p_evidence_rows: [evidenceJson],
          p_revision_payload_enc: null,
          p_reconciliation_payload_enc: null,
          p_audit_entity_hash: audit.entityHash,
          p_audit_payload_enc: audit.payloadEnc,
        });

        if (error) {
          throw new HttpError(error.message, 400);
        }

        return {
          day: { ...nextDay, version: Number(version ?? 1) },
          auditEvent: audit.record,
        };
      }

      if (payload.action === "clock-out") {
        const current = existingDays.find((d) => d.id === payload.dayId);
        if (!current) {
          throw new HttpError("Attendance record not found.", 404);
        }
        if (current.outAt) {
          throw new HttpError("Time out has already been recorded for this day.", 409);
        }
        await verifyEvidenceUploaded(member.practicumId, payload.outImage);

        const nowIso = new Date().toISOString();
        const nextRevision = (current.outImage?.revision ?? 0) + 1;
        const outImage: EvidenceRecord = {
          ...payload.outImage,
          received: nowIso,
          revision: nextRevision,
        };

        const nextDay: AttendanceDayPayload = {
          ...current,
          outAt: payload.outAt,
          noon: Boolean(payload.noon),
          breakMinutes: payload.noon ? payload.breakMinutes : 0,
          other: payload.other,
          credited: 0,
          reference: "",
          status: "Pending reconciliation",
          outImage,
        };

        validateAttendanceDay(nextDay, existingDays);

        const workDateHash = await hmacBlindIndex(
          `work_date:${member.practicumId}:${nextDay.date}`,
        );
        const dayEnc = await encryptAtRest(nextDay, `attendance_days:${current.id}`);
        const evidenceJson = await buildEvidenceRowJson(
          member.practicumId,
          current.id,
          "out",
          outImage,
        );
        const audit = await prepareAuditRow({
          practicumId: member.practicumId,
          actorId: member.userId,
          actorName: member.displayName,
          action: "Time Out",
          entity: "Attendance",
          record: nextDay.date,
          summary: "Recorded time out with verified clock evidence.",
          before: current,
          after: nextDay,
        });

        const { data: version, error } = await admin.rpc("finalize_attendance_atomic", {
          p_day_id: current.id,
          p_practicum_id: member.practicumId,
          p_work_date_hash: workDateHash,
          p_payload_enc: dayEnc,
          p_expected_version: payload.expectedVersion ?? current.version,
          p_actor_id: member.userId,
          p_evidence_rows: [evidenceJson],
          p_revision_payload_enc: null,
          p_reconciliation_payload_enc: null,
          p_audit_entity_hash: audit.entityHash,
          p_audit_payload_enc: audit.payloadEnc,
        });

        if (error) {
          throw new HttpError(error.message, 409);
        }

        return {
          day: { ...nextDay, version: Number(version ?? current.version + 1) },
          auditEvent: audit.record,
        };
      }

      if (payload.action === "correct") {
        const current = existingDays.find((d) => d.id === payload.dayId);
        if (!current) {
          throw new HttpError("Attendance record not found.", 404);
        }

        const reason = sanitizeText(payload.reason ?? "", 500);
        if (reason.length < 5) {
          throw new HttpError("Enter a correction reason of at least 5 characters.", 400);
        }

        const nowIso = new Date().toISOString();
        const inDate = manilaDateKey(new Date(payload.inAt));
        const evidenceRows = [];
        let nextInImage = current.inImage;
        let nextOutImage = payload.incomplete ? undefined : current.outImage;

        if (payload.inImage) {
          await verifyEvidenceUploaded(member.practicumId, payload.inImage);
          nextInImage = {
            ...payload.inImage,
            received: nowIso,
            revision: (current.inImage?.revision ?? 0) + 1,
          };
          evidenceRows.push(
            await buildEvidenceRowJson(member.practicumId, current.id, "in", nextInImage),
          );
        }

        if (!payload.incomplete && payload.outImage) {
          await verifyEvidenceUploaded(member.practicumId, payload.outImage);
          nextOutImage = {
            ...payload.outImage,
            received: nowIso,
            revision: (current.outImage?.revision ?? 0) + 1,
          };
          evidenceRows.push(
            await buildEvidenceRowJson(member.practicumId, current.id, "out", nextOutImage),
          );
        }

        const nextDay: AttendanceDayPayload = {
          id: current.id,
          date: inDate,
          inAt: payload.inAt,
          outAt: payload.incomplete ? "" : payload.outAt,
          noon: payload.incomplete ? null : payload.noon,
          breakMinutes: payload.incomplete || !payload.noon ? 0 : payload.breakMinutes,
          other: payload.incomplete ? 0 : payload.other,
          credited: 0,
          reference: "",
          status: payload.incomplete ? "Incomplete" : "Corrected",
          ...(nextInImage ? { inImage: nextInImage } : {}),
          ...(nextOutImage ? { outImage: nextOutImage } : {}),
        };

        validateAttendanceDay(nextDay, existingDays);

        const workDateHash = await hmacBlindIndex(
          `work_date:${member.practicumId}:${nextDay.date}`,
        );
        const dayEnc = await encryptAtRest(nextDay, `attendance_days:${current.id}`);
        const revisionEnc = await encryptAtRest(
          {
            reason,
            actorName: member.displayName,
            before: current,
            after: nextDay,
          },
          `attendance_revisions:${current.id}`,
        );
        const audit = await prepareAuditRow({
          practicumId: member.practicumId,
          actorId: member.userId,
          actorName: member.displayName,
          action: "Corrected",
          entity: "Attendance",
          record: nextDay.date,
          summary: "Updated attendance and cleared previously recorded credit.",
          reason,
          before: current,
          after: nextDay,
        });

        const { data: version, error } = await admin.rpc("finalize_attendance_atomic", {
          p_day_id: current.id,
          p_practicum_id: member.practicumId,
          p_work_date_hash: workDateHash,
          p_payload_enc: dayEnc,
          p_expected_version: payload.expectedVersion ?? current.version,
          p_actor_id: member.userId,
          p_evidence_rows: evidenceRows,
          p_revision_payload_enc: revisionEnc,
          p_reconciliation_payload_enc: null,
          p_audit_entity_hash: audit.entityHash,
          p_audit_payload_enc: audit.payloadEnc,
        });

        if (error) {
          throw new HttpError(error.message, 409);
        }

        return {
          day: { ...nextDay, version: Number(version ?? current.version + 1) },
          auditEvent: audit.record,
        };
      }

      if (payload.action === "reconcile") {
        const current = existingDays.find((d) => d.id === payload.dayId);
        if (!current) {
          throw new HttpError("Attendance record not found.", 404);
        }

        const reference = sanitizeText(payload.reference ?? "", 200);
        if (reference.length < 3) {
          throw new HttpError(
            "Enter the external reconciliation reference (at least 3 characters).",
            400,
          );
        }

        if (!current.outAt || current.noon === null || current.status === "Incomplete") {
          throw new HttpError("Complete the record before reconciling credit.", 400);
        }

        const { data: companyRow, error: companyErr } = await admin
          .from("company_profiles")
          .select("profile_enc")
          .eq("practicum_id", member.practicumId)
          .single();

        if (companyErr || !companyRow) {
          throw new HttpError("Practicum profile not found.", 404);
        }

        const profile = await decryptAtRest<PracticumProfilePayload>(
          companyRow.profile_enc,
          `company_profiles:${member.practicumId}`,
        );
        const limit = creditLimitForDay(current, profile);

        if (!Number.isInteger(payload.credited) || payload.credited < 0 || payload.credited > limit) {
          throw new HttpError("Credited minutes must be within the policy limit.", 400);
        }

        const nextDay: AttendanceDayPayload = {
          ...current,
          credited: payload.credited,
          reference,
          status: "Credited",
        };

        const workDateHash = await hmacBlindIndex(
          `work_date:${member.practicumId}:${nextDay.date}`,
        );
        const dayEnc = await encryptAtRest(nextDay, `attendance_days:${current.id}`);
        const reconciliationEnc = await encryptAtRest(
          {
            creditedMinutes: payload.credited,
            externalReference: reference,
            actorName: member.displayName,
          },
          `reconciliation_records:${current.id}`,
        );
        const hoursText = `${Math.floor(payload.credited / 60)}h ${payload.credited % 60}m`;
        const audit = await prepareAuditRow({
          practicumId: member.practicumId,
          actorId: member.userId,
          actorName: member.displayName,
          action: "Reconciled",
          entity: "Attendance",
          record: current.date,
          summary: `Recorded ${hoursText} of credit against ${reference}.`,
          before: current,
          after: nextDay,
        });

        const { data: version, error } = await admin.rpc("finalize_attendance_atomic", {
          p_day_id: current.id,
          p_practicum_id: member.practicumId,
          p_work_date_hash: workDateHash,
          p_payload_enc: dayEnc,
          p_expected_version: payload.expectedVersion ?? current.version,
          p_actor_id: member.userId,
          p_evidence_rows: [],
          p_revision_payload_enc: null,
          p_reconciliation_payload_enc: reconciliationEnc,
          p_audit_entity_hash: audit.entityHash,
          p_audit_payload_enc: audit.payloadEnc,
        });

        if (error) {
          throw new HttpError(error.message, 409);
        }

        return {
          day: { ...nextDay, version: Number(version ?? current.version + 1) },
          auditEvent: audit.record,
        };
      }

      throw new HttpError("Unsupported attendance action.", 400);
    },
  );
}

registerDenoServe(handler);
