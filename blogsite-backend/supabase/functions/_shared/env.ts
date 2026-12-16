export interface BackendEnv {
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  dataEncryptionKey: string;
  transportSealKey: string;
  blindIndexKey: string;
  allowedOrigins: string[];
}

type EnvHolder = {
  Deno?: { env?: { get(key: string): string | undefined } };
  process?: { env?: Record<string, string | undefined> };
};

export function readEnv(name: string): string | undefined {
  const host = globalThis as unknown as EnvHolder;
  return host.Deno?.env?.get(name) ?? host.process?.env?.[name];
}

export function requireEnv(name: string): string {
  const value = readEnv(name)?.trim();
  if (!value) {
    throw new Error(`Missing required backend secret: ${name}`);
  }
  return value;
}

export function getBackendEnv(): BackendEnv {
  const rawOrigins = readEnv("ALLOWED_ORIGINS") ?? "http://localhost:8443,http://localhost:4173";
  return {
    supabaseUrl: requireEnv("SUPABASE_URL"),
    supabaseAnonKey: requireEnv("SUPABASE_ANON_KEY"),
    supabaseServiceRoleKey: requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
    dataEncryptionKey: requireEnv("DATA_ENCRYPTION_KEY"),
    transportSealKey: requireEnv("TRANSPORT_SEAL_KEY"),
    blindIndexKey: requireEnv("BLIND_INDEX_KEY"),
    allowedOrigins: rawOrigins
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  };
}
