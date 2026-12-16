import { appendAuditEvent } from "../_shared/audit.ts";
import { authenticateRequest, requireOwner } from "../_shared/auth.ts";
import { decryptAtRest, encryptAtRest } from "../_shared/crypto.ts";
import { handleEncryptedJson, HttpError, registerDenoServe } from "../_shared/http.ts";
import { createServiceClient } from "../_shared/supabase.ts";
import {
  validateProfilePayload,
  type PracticumProfilePayload,
} from "../_shared/validation.ts";

type SettingsRequest = {
  action: "update-profile";
  sessionToken?: string;
  profile: PracticumProfilePayload;
};

export async function handler(req: Request): Promise<Response> {
  return await handleEncryptedJson<SettingsRequest, unknown>(
    req,
    "settings",
    async (payload, ctx) => {
      const member = await authenticateRequest(ctx.req, payload.sessionToken);
      requireOwner(member);
      const admin = createServiceClient();

      if (payload.action === "update-profile") {
        const nextProfile = validateProfilePayload(payload.profile);

        const { data: existingRow } = await admin
          .from("company_profiles")
          .select("profile_enc")
          .eq("practicum_id", member.practicumId)
          .maybeSingle();

        const beforeProfile = existingRow
          ? await decryptAtRest<PracticumProfilePayload>(
              existingRow.profile_enc,
              `company_profiles:${member.practicumId}`,
            )
          : undefined;

        const profileEnc = await encryptAtRest(
          nextProfile,
          `company_profiles:${member.practicumId}`,
        );
        const configEnc = await encryptAtRest(
          {
            targetMinutes: nextProfile.hours * 60,
            breakDefault: nextProfile.breakDefault,
            dailyCap: nextProfile.dailyCap,
            weekends: nextProfile.weekends,
            startDate: nextProfile.start,
            endDate: nextProfile.end,
          },
          `practicums:${member.practicumId}:config`,
        );

        const [{ error: companyErr }, { error: practicumErr }, { error: profileErr }] =
          await Promise.all([
            admin
              .from("company_profiles")
              .upsert(
                { practicum_id: member.practicumId, profile_enc: profileEnc },
                { onConflict: "practicum_id" },
              ),
            admin
              .from("practicums")
              .update({ config_enc: configEnc })
              .eq("id", member.practicumId),
            admin
              .from("profiles")
              .update({
                display_name_enc: await encryptAtRest(
                  nextProfile.student,
                  `profiles:${member.userId}:display_name`,
                ),
              })
              .eq("user_id", member.userId),
          ]);

        if (companyErr || practicumErr || profileErr) {
          throw new HttpError("Settings could not be saved.", 500);
        }

        const auditEvent = await appendAuditEvent({
          practicumId: member.practicumId,
          actorId: member.userId,
          actorName: nextProfile.student,
          action: "Updated",
          entity: "Settings",
          record: "Practicum profile",
          summary: "Saved company and practicum settings.",
          before: beforeProfile,
          after: nextProfile,
        });

        return { profile: nextProfile, auditEvent };
      }

      throw new HttpError("Unsupported settings action.", 400);
    },
  );
}

registerDenoServe(handler);
