import { appendAuditEvent } from "../_shared/audit.ts";
import { authenticateRequest, sealSession } from "../_shared/auth.ts";
import { decryptAtRest, encryptAtRest, hashPassword, hmacBlindIndex, sha256Hex } from "../_shared/crypto.ts";
import { handleEncryptedJson, HttpError, registerDenoServe } from "../_shared/http.ts";
import { enforceRateLimit } from "../_shared/rate-limit.ts";
import { createAuthClient, createServiceClient } from "../_shared/supabase.ts";
import { sanitizeText, validateEmail } from "../_shared/validation.ts";

type AuthRequest =
  | { action: "login"; email: string; password: string }
  | { action: "session"; sessionToken?: string }
  | { action: "logout"; sessionToken?: string }
  | { action: "verify-invitation"; token: string }
  | { action: "register-adviser"; token: string; email: string; name: string; password: string };

export async function handler(req: Request): Promise<Response> {
  return await handleEncryptedJson<AuthRequest, unknown>(req, "auth", async (payload, ctx) => {
    if (payload.action === "login") {
      await enforceRateLimit(ctx.req, "auth:login", 60, 15);
      const email = validateEmail(payload.email ?? "");
      const password = payload.password ?? "";
      if (password.length < 8) {
        throw new HttpError("Enter at least 8 characters.", 400);
      }

      const authClient = createAuthClient();
      const { data: signInData, error: signInError } = await authClient.auth.signInWithPassword({
        email,
        password,
      });

      if (signInError || !signInData.session || !signInData.user) {
        throw new HttpError(
          "Email or password is incorrect, or the invitation was revoked.",
          401,
        );
      }

      const userId = signInData.user.id;
      const admin = createServiceClient();
      const { data: member, error: memberError } = await admin
        .from("practicum_members")
        .select("practicum_id, role, status, revoked_at")
        .eq("user_id", userId)
        .eq("status", "active")
        .is("revoked_at", null)
        .maybeSingle();

      if (memberError || !member) {
        throw new HttpError(
          "Email or password is incorrect, or the invitation was revoked.",
          403,
        );
      }

      const { data: profileRow } = await admin
        .from("profiles")
        .select("display_name_enc")
        .eq("user_id", userId)
        .single();

      const displayName = profileRow
        ? await decryptAtRest<string>(
            profileRow.display_name_enc,
            `profiles:${userId}:display_name`,
          )
        : email;

      const sessionToken = await sealSession({
        userId,
        accessToken: signInData.session.access_token,
        refreshToken: signInData.session.refresh_token,
      });

      return {
        sessionToken,
        role: member.role,
        userId,
        displayName,
        email,
      };
    }

    if (payload.action === "session") {
      const member = await authenticateRequest(ctx.req, payload.sessionToken);
      return {
        valid: true,
        role: member.role,
        userId: member.userId,
        displayName: member.displayName,
        email: member.email,
        ...(member.refreshedSessionToken ? { sessionToken: member.refreshedSessionToken } : {}),
      };
    }

    if (payload.action === "logout") {
      return { ok: true };
    }

    if (payload.action === "verify-invitation") {
      await enforceRateLimit(ctx.req, "auth:verify-invite", 60, 30);
      const token = (payload.token ?? "").trim();
      if (!token) {
        return { valid: false };
      }

      const tokenHash = await sha256Hex(token);
      const admin = createServiceClient();
      const { data: invite } = await admin
        .from("invitations")
        .select("status, expires_at, used_at, revoked_at")
        .eq("token_hash", tokenHash)
        .maybeSingle();

      const valid = Boolean(
        invite &&
          invite.status === "Pending" &&
          !invite.used_at &&
          !invite.revoked_at &&
          Date.parse(invite.expires_at) > Date.now(),
      );
      return { valid };
    }

    if (payload.action === "register-adviser") {
      await enforceRateLimit(ctx.req, "auth:register-adviser", 60, 10);
      const token = (payload.token ?? "").trim();
      const email = validateEmail(payload.email ?? "");
      const name = sanitizeText(payload.name ?? "", 150);
      const password = payload.password ?? "";

      if (!token) {
        throw new HttpError("Invitation no longer available.", 400);
      }
      if (name.length < 3) {
        throw new HttpError("Enter your full name.", 400);
      }
      if (password.length < 8) {
        throw new HttpError("Enter at least 8 characters.", 400);
      }

      const tokenHash = await sha256Hex(token);
      const emailHash = await hmacBlindIndex(email);
      const admin = createServiceClient();

      const { data: invite } = await admin
        .from("invitations")
        .select("id, practicum_id, email_hash, status, expires_at, used_at, revoked_at")
        .eq("token_hash", tokenHash)
        .maybeSingle();

      if (
        !invite ||
        invite.status !== "Pending" ||
        invite.used_at ||
        invite.revoked_at ||
        Date.parse(invite.expires_at) <= Date.now()
      ) {
        throw new HttpError("Invitation no longer available.", 400);
      }

      if (invite.email_hash !== emailHash) {
        throw new HttpError("Use the email address named in your active invitation.", 403);
      }

      const { data: existingProfile } = await admin
        .from("profiles")
        .select("user_id")
        .eq("email_hash", emailHash)
        .maybeSingle();

      let userId: string;
      if (existingProfile?.user_id) {
        userId = existingProfile.user_id;
        const { error: updateUserErr } = await admin.auth.admin.updateUserById(userId, {
          password,
          email_confirm: true,
        });
        if (updateUserErr) {
          throw new HttpError("Unable to register adviser account.", 400);
        }
      } else {
        const { data: created, error: createErr } = await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { display_name: name },
        });
        if (createErr || !created.user) {
          throw new HttpError(createErr?.message ?? "Unable to create adviser account.", 400);
        }
        userId = created.user.id;
      }

      const passwordHash = await hashPassword(password);
      const displayNameEnc = await encryptAtRest(name, `profiles:${userId}:display_name`);
      const emailEnc = await encryptAtRest(email, `profiles:${userId}:email`);

      const { data: practicumId, error: consumeError } = await admin.rpc("consume_invitation_atomic", {
        p_token_hash: tokenHash,
        p_email_hash: emailHash,
        p_user_id: userId,
        p_display_name_enc: displayNameEnc,
        p_email_enc: emailEnc,
        p_password_hash: passwordHash,
      });

      if (consumeError || !practicumId) {
        throw new HttpError(consumeError?.message ?? "Invitation no longer available.", 400);
      }

      await appendAuditEvent({
        practicumId: String(practicumId),
        actorId: userId,
        actorName: name,
        action: "Accepted",
        entity: "Invitation",
        record: email,
        summary: "Adviser registered with email-bound invitation.",
      });

      const authClient = createAuthClient();
      const { data: signInData, error: signInError } = await authClient.auth.signInWithPassword({
        email,
        password,
      });

      if (signInError || !signInData.session) {
        throw new HttpError("Account created, but automatic sign-in failed.", 500);
      }

      const sessionToken = await sealSession({
        userId,
        accessToken: signInData.session.access_token,
        refreshToken: signInData.session.refresh_token,
      });

      return {
        sessionToken,
        role: "adviser",
        userId,
        displayName: name,
        email,
      };
    }

    throw new HttpError("Unsupported auth action.", 400);
  });
}

registerDenoServe(handler);
