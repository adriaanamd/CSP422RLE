import { encryptAtRest, hmacBlindIndex } from "./crypto.ts";
import { createServiceClient } from "./supabase.ts";

export interface AuditInput {
  practicumId: string;
  actorId: string;
  actorName: string;
  action: string;
  entity: string;
  record: string;
  summary: string;
  reason?: string;
  before?: unknown;
  after?: unknown;
}

export interface AuditRecord {
  id: string;
  date: string;
  actor: string;
  action: string;
  entity: string;
  record: string;
  summary: string;
  reason?: string;
  before?: unknown;
  after?: unknown;
}

export async function prepareAuditRow(input: AuditInput): Promise<{
  id: string;
  entityHash: string;
  payloadEnc: string;
  record: AuditRecord;
}> {
  const id = crypto.randomUUID();
  const date = new Date().toISOString();
  const record: AuditRecord = {
    id,
    date,
    actor: input.actorName,
    action: input.action,
    entity: input.entity,
    record: input.record,
    summary: input.summary,
    ...(input.reason ? { reason: input.reason } : {}),
    ...(input.before !== undefined ? { before: input.before } : {}),
    ...(input.after !== undefined ? { after: input.after } : {}),
  };

  const entityHash = await hmacBlindIndex(`audit_entity:${input.entity}`);
  const payloadEnc = await encryptAtRest(record, `audit_events:${input.practicumId}`);
  return { id, entityHash, payloadEnc, record };
}

export async function appendAuditEvent(input: AuditInput): Promise<AuditRecord> {
  const prepared = await prepareAuditRow(input);
  const admin = createServiceClient();
  const { error } = await admin.from("audit_events").insert({
    id: prepared.id,
    practicum_id: input.practicumId,
    actor_id: input.actorId,
    entity_hash: prepared.entityHash,
    payload_enc: prepared.payloadEnc,
  });

  if (error) {
    throw new Error(`Failed to append audit event: ${error.message}`);
  }

  return prepared.record;
}
