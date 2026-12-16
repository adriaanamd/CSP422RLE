import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getBackendEnv } from "./env.ts";

type TestClientOverride = {
  createServiceClient?: () => SupabaseClient;
  createAuthClient?: () => SupabaseClient;
};

export function createServiceClient(): SupabaseClient {
  const override = (globalThis as { __OJT_SUPABASE_OVERRIDE__?: TestClientOverride })
    .__OJT_SUPABASE_OVERRIDE__;
  if (override?.createServiceClient) {
    return override.createServiceClient();
  }

  const env = getBackendEnv();
  return createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export function createAuthClient(): SupabaseClient {
  const override = (globalThis as { __OJT_SUPABASE_OVERRIDE__?: TestClientOverride })
    .__OJT_SUPABASE_OVERRIDE__;
  if (override?.createAuthClient) {
    return override.createAuthClient();
  }

  const env = getBackendEnv();
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
