import { appendAuditEvent } from "../_shared/audit.ts";
import { authenticateRequest, requireOwner } from "../_shared/auth.ts";
import {
  decryptAtRest,
  encryptAtRest,
  hmacBlindIndex,
  sha256Hex,
  toBase64Url,
} from "../_shared/crypto.ts";
import { handleEncryptedJson, HttpError, registerDenoServe } from "../_shared/http.ts";
import { createServiceClient } from "../_shared/supabase.ts";
import {
  validateEmail,
  validateProfilePayload,
  type PracticumProfilePayload,
} from "../_shared/validation.ts";

type SettingsRequest =
  | {
      action: "update-profile";
      sessionToken?: string;
      profile: PracticumProfilePayload;
    }
  | {
      action: "invite-adviser";
      sessionToken?: string;
      email: string;
    }
  | {
      action: "revoke-adviser";
      sessionToken?: string;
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

      if (payload.action === "invite-adviser") {
        const email = validateEmail(payload.email ?? "");
        const { data: latestInvite } = await admin
          .from("invitations")
          .select("id, status, created_at, expires_at")
          .eq("practicum_id", member.practicumId)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (latestInvite?.status === "Accepted") {
          throw new HttpError("Revoke existing access before issuing another invitation.", 409);
        }

        if (latestInvite?.status === "Pending") {
          await admin
            .from("invitations")
            .update({ status: "Revoked", revoked_at: new Date().toISOString() })
            .eq("id", latestInvite.id);
        }

        const rawToken = toBase64Url(crypto.getRandomValues(new Uint8Array(24)));
        const tokenHash = await sha256Hex(rawToken);
        const emailHash = await hmacBlindIndex(email);
        const inviteId = crypto.randomUUID();
        const createdIso = new Date().toISOString();
        const expiresIso = new Date(Date.now() + 7 * 86_400_000).toISOString();
        const emailEnc = await encryptAtRest(email, `invitations:${inviteId}`);

        const { error: insertError } = await admin.from("invitations").insert({
          id: inviteId,
          practicum_id: member.practicumId,
          email_hash: emailHash,
          token_hash: tokenHash,
          email_enc: emailEnc,
          status: "Pending",
          expires_at: expiresIso,
          created_by: member.userId,
          created_at: createdIso,
        });

        if (insertError) {
          throw new HttpError("Failed to generate adviser invitation.", 500);
        }

        const auditEvent = await appendAuditEvent({
          practicumId: member.practicumId,
          actorId: member.userId,
          actorName: member.displayName,
          action: "Invited",
          entity: "Invitation",
          record: email,
          summary: "Generated an email-bound single-use adviser invitation.",
          before: latestInvite?.status,
          after: "Pending",
        });

        return {
          invitation: {
            email,
            token: rawToken,
            created: createdIso,
            expiresAt: expiresIso,
            status: "Pending" as const,
          },
          auditEvent,
        };
      }

      if (payload.action === "revoke-adviser") {
        const { data: latestInvite } = await admin
          .from("invitations")
          .select("id, email_enc, status, created_at, expires_at")
          .eq("practicum_id", member.practicumId)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (!latestInvite) {
          throw new HttpError("No adviser invitation found.", 404);
        }

        const revokedAt = new Date().toISOString();
        await Promise.all([
          admin
            .from("invitations")
            .update({ status: "Revoked", revoked_at: revokedAt })
            .eq("id", latestInvite.id),
          admin
            .from("practicum_members")
            .update({ status: "revoked", revoked_at: revokedAt })
            .eq("practicum_id", member.practicumId)
            .eq("role", "adviser")
            .eq("status", "active"),
        ]);

        const email = await decryptAtRest<string>(
          latestInvite.email_enc,
          `invitations:${latestInvite.id}`,
        );

        const auditEvent = await appendAuditEvent({
          practicumId: member.practicumId,
          actorId: member.userId,
          actorName: member.displayName,
          action: "Revoked",
          entity: "Invitation",
          record: email,
          summary: "Revoked invited adviser access.",
          before: latestInvite.status,
          after: "Revoked",
        });

        return {
          invitation: {
            email,
            token: "",
            created: latestInvite.created_at,
            expiresAt: latestInvite.expires_at,
            status: "Revoked" as const,
          },
          auditEvent,
        };
      }

      throw new HttpError("Unsupported settings action.", 400);
    },
  );
}

registerDenoServe(handler);
