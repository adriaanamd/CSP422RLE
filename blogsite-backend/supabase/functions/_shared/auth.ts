import { decryptAesGcmJson, decryptAtRest, encryptAesGcmJson, parseKeyBytes } from "./crypto.ts";
import { getBackendEnv } from "./env.ts";
import { createAuthClient, createServiceClient } from "./supabase.ts";

const SESSION_SEAL_AAD = "ojt-session-seal-v1";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type AppRole = "student" | "adviser";

export interface SealedSessionPayload {
  userId: string;
  accessToken: string;
  refreshToken: string;
  issuedAt: number;
  exp: number;
}

export interface AuthenticatedMember {
  userId: string;
  practicumId: string;
  role: AppRole;
  displayName: string;
  email: string;
  refreshedSessionToken?: string;
}

export class AuthError extends Error {
  status: number;

  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

export async function sealSession(payload: {
  userId: string;
  accessToken: string;
  refreshToken: string;
}): Promise<string> {
  const sealKey = parseKeyBytes(getBackendEnv().transportSealKey);
  const now = Date.now();
  const { iv, ct } = await encryptAesGcmJson(
    sealKey,
    {
      ...payload,
      issuedAt: now,
      exp: now + SESSION_TTL_MS,
    } satisfies SealedSessionPayload,
    SESSION_SEAL_AAD,
  );
  return `${iv}.${ct}`;
}

export async function unsealSession(sessionToken: string): Promise<SealedSessionPayload> {
  const [iv, ct] = sessionToken.split(".");
  if (!iv || !ct) {
    throw new AuthError("Malformed session token.", 401);
  }
  try {
    const sealKey = parseKeyBytes(getBackendEnv().transportSealKey);
    const payload = await decryptAesGcmJson<SealedSessionPayload>(sealKey, iv, ct, SESSION_SEAL_AAD);
    if (!payload.exp || payload.exp <= Date.now()) {
      throw new AuthError("Session expired. Sign in again.", 401);
    }
    return payload;
  } catch (error) {
    if (error instanceof AuthError) {
      throw error;
    }
    throw new AuthError("Invalid session token.", 401);
  }
}

export async function authenticateRequest(
  req: Request,
  bodySessionToken?: string,
): Promise<AuthenticatedMember> {
  const rawSession = bodySessionToken || req.headers.get("x-ojt-session")?.trim();
  if (!rawSession) {
    throw new AuthError("Authentication required.", 401);
  }

  const sealed = await unsealSession(rawSession);
  const admin = createServiceClient();
  let activeUserId = sealed.userId;
  let refreshedSessionToken: string | undefined;

  const { data: userData, error: userError } = await admin.auth.getUser(sealed.accessToken);
  if (userError || !userData?.user) {
    const authClient = createAuthClient();
    const { data: refreshed, error: refreshError } = await authClient.auth.refreshSession({
      refresh_token: sealed.refreshToken,
    });
    if (refreshError || !refreshed.session || !refreshed.user) {
      throw new AuthError("Session expired. Please sign in again.", 401);
    }
    activeUserId = refreshed.user.id;
    refreshedSessionToken = await sealSession({
      userId: activeUserId,
      accessToken: refreshed.session.access_token,
      refreshToken: refreshed.session.refresh_token,
    });
  } else {
    activeUserId = userData.user.id;
  }

  const { data: member, error: memberError } = await admin
    .from("practicum_members")
    .select("practicum_id, role, status, revoked_at")
    .eq("user_id", activeUserId)
    .eq("status", "active")
    .is("revoked_at", null)
    .maybeSingle();

  if (memberError || !member) {
    throw new AuthError("Workspace access has been revoked or is not authorized.", 403);
  }

  const { data: profileRow, error: profileError } = await admin
    .from("profiles")
    .select("display_name_enc, email_enc")
    .eq("user_id", activeUserId)
    .single();

  if (profileError || !profileRow) {
    throw new AuthError("User profile is missing.", 403);
  }

  const displayName = await decryptAtRest<string>(
    profileRow.display_name_enc,
    `profiles:${activeUserId}:display_name`,
  );
  const email = await decryptAtRest<string>(profileRow.email_enc, `profiles:${activeUserId}:email`);

  return {
    userId: activeUserId,
    practicumId: member.practicum_id,
    role: member.role as AppRole,
    displayName,
    email,
    refreshedSessionToken,
  };
}

export function requireOwner(member: AuthenticatedMember): void {
  if (member.role !== "student") {
    throw new AuthError("This action is available to the student owner only.", 403);
  }
}
