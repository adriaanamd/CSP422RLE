import { authenticateRequest, sealSession } from "../_shared/auth.ts";
import { decryptAtRest } from "../_shared/crypto.ts";
import { handleEncryptedJson, HttpError, registerDenoServe } from "../_shared/http.ts";
import { enforceRateLimit } from "../_shared/rate-limit.ts";
import { createAuthClient, createServiceClient } from "../_shared/supabase.ts";
import { validateEmail } from "../_shared/validation.ts";

type AuthRequest =
  | { action: "login"; email: string; password: string }
  | { action: "session"; sessionToken?: string }
  | { action: "logout"; sessionToken?: string };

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

    throw new HttpError("Unsupported auth action.", 400);
  });
}

registerDenoServe(handler);
