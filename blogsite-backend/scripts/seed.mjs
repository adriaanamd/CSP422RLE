import { readFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "..");

function loadDotEnv(envPath) {
  if (!existsSync(envPath)) return;
  const content = readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadDotEnv(path.join(backendRoot, ".env"));

function requireEnv(name) {
  const val = process.env[name]?.trim();
  if (!val) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return val;
}

const textEncoder = new TextEncoder();

function toBase64Url(bytes) {
  return Buffer.from(bytes)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function parseKeyBytes(secret) {
  const trimmed = secret.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return new Uint8Array(Buffer.from(trimmed, "hex"));
  }
  const padded = trimmed.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((trimmed.length + 3) % 4);
  const bytes = new Uint8Array(Buffer.from(padded, "base64"));
  if (bytes.length !== 32) {
    throw new Error("Encryption/blind-index key must be 32 bytes (256 bits).");
  }
  return bytes;
}

async function encryptAtRest(keyBytes, payload, aad) {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "AES-GCM", length: 256 }, false, [
    "encrypt",
  ]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      tagLength: 128,
      additionalData: textEncoder.encode(aad),
    },
    key,
    textEncoder.encode(JSON.stringify(payload)),
  );
  return `v1.${toBase64Url(iv)}.${toBase64Url(new Uint8Array(encrypted))}`;
}

async function hmacBlindIndex(keyBytes, value) {
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, textEncoder.encode(value.trim()));
  return Buffer.from(sig).toString("hex");
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iterations = 310_000;
  const material = await crypto.subtle.importKey("raw", textEncoder.encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    material,
    256,
  );
  return `pbkdf2_sha256$${iterations}$${toBase64Url(salt)}$${toBase64Url(new Uint8Array(bits))}`;
}

async function findUserByEmail(admin, email) {
  let page = 1;
  while (true) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw error;
    const match = data.users.find((u) => u.email?.toLowerCase() === email);
    if (match) return match;
    if (data.users.length < 100) return null;
    page += 1;
  }
}

function resolveSecretKey(supabaseUrl) {
  const fromEnv =
    process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (fromEnv) {
    return fromEnv;
  }

  const refMatch = supabaseUrl.match(/^https:\/\/([a-z0-9]+)\.supabase\.co/i);
  if (!refMatch) {
    throw new Error("Missing SUPABASE_SECRET_KEY in environment.");
  }

  try {
    const raw = execSync(
      `npx --yes supabase projects api-keys --remote=${refMatch[1]} --reveal --output json`,
      { cwd: backendRoot, encoding: "utf8" },
    );
    const parsed = JSON.parse(raw.slice(raw.search(/[[{]/)));
    const entries = Array.isArray(parsed) ? parsed : (parsed.keys ?? []);
    const secretEntry = entries.find((k) => k.type === "secret" && k.api_key);
    if (secretEntry?.api_key) {
      return secretEntry.api_key;
    }
  } catch {
    // Fall through to clear error message below.
  }

  throw new Error(
    "Missing SUPABASE_SECRET_KEY. Set it in .env or authenticate the Supabase CLI (`npx supabase login`).",
  );
}

async function main() {
  const supabaseUrl = requireEnv("SUPABASE_URL");
  const secretKey = resolveSecretKey(supabaseUrl);
  const dataKey = parseKeyBytes(requireEnv("DATA_ENCRYPTION_KEY"));
  const blindKey = parseKeyBytes(requireEnv("BLIND_INDEX_KEY"));

  const ownerEmail = requireEnv("SEED_OWNER_EMAIL").toLowerCase();
  const ownerPassword = requireEnv("SEED_OWNER_PASSWORD");
  const ownerName = process.env.SEED_OWNER_NAME?.trim() || "Adriaan M. Dimate";
  const ownerProgram =
    process.env.SEED_OWNER_PROGRAM?.trim() || "Bachelor of Science in Computer Science";
  const ownerAdviser = process.env.SEED_OWNER_ADVISER?.trim() || "Prof. Kenneth V. Bautista";

  const admin = createClient(supabaseUrl, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  let user = await findUserByEmail(admin, ownerEmail);
  if (user) {
    const { data: updated, error } = await admin.auth.admin.updateUserById(user.id, {
      password: ownerPassword,
      email_confirm: true,
      user_metadata: { display_name: ownerName },
    });
    if (error) throw error;
    user = updated.user;
  } else {
    const { data: created, error } = await admin.auth.admin.createUser({
      email: ownerEmail,
      password: ownerPassword,
      email_confirm: true,
      user_metadata: { display_name: ownerName },
    });
    if (error) throw error;
    user = created.user;
  }

  const userId = user.id;
  const emailHash = await hmacBlindIndex(blindKey, ownerEmail);
  const emailEnc = await encryptAtRest(dataKey, ownerEmail, `profiles:${userId}:email`);
  const displayNameEnc = await encryptAtRest(dataKey, ownerName, `profiles:${userId}:display_name`);
  const passwordHash = await hashPassword(ownerPassword);

  const { error: profileErr } = await admin.from("profiles").upsert(
    {
      user_id: userId,
      email_hash: emailHash,
      email_enc: emailEnc,
      display_name_enc: displayNameEnc,
      password_hash: passwordHash,
    },
    { onConflict: "user_id" },
  );
  if (profileErr) throw profileErr;

  const { data: existingPracticum } = await admin
    .from("practicums")
    .select("id")
    .eq("owner_id", userId)
    .maybeSingle();

  const practicumId = existingPracticum?.id ?? crypto.randomUUID();
  const timezoneEnc = await encryptAtRest(dataKey, "Asia/Manila", `practicums:${practicumId}:tz`);
  const configEnc = await encryptAtRest(
    dataKey,
    {
      targetMinutes: 400 * 60,
      breakDefault: 60,
      dailyCap: 8,
      weekends: false,
      startDate: "",
      endDate: "",
    },
    `practicums:${practicumId}:config`,
  );

  if (!existingPracticum) {
    const { error: pErr } = await admin.from("practicums").insert({
      id: practicumId,
      owner_id: userId,
      timezone_enc: timezoneEnc,
      config_enc: configEnc,
    });
    if (pErr) throw pErr;
  }

  const { error: memberErr } = await admin.from("practicum_members").upsert(
    {
      practicum_id: practicumId,
      user_id: userId,
      role: "student",
      status: "active",
      invited_by: userId,
      revoked_at: null,
    },
    { onConflict: "practicum_id,user_id" },
  );
  if (memberErr) throw memberErr;

  const { data: existingCompany } = await admin
    .from("company_profiles")
    .select("practicum_id")
    .eq("practicum_id", practicumId)
    .maybeSingle();

  if (!existingCompany) {
    const initialProfile = {
      company: "",
      logo: "",
      address: "",
      department: "",
      position: "",
      supervisor: "",
      designation: "",
      contact: "",
      start: "",
      end: "",
      student: ownerName,
      studentId: "",
      program: ownerProgram,
      section: "",
      adviser: ownerAdviser,
      hours: 400,
      breakDefault: 60,
      dailyCap: 8,
      weekends: false,
      publicPlacement:
        "An internship journal documenting practical software engineering work, lessons learned, and weekly reflections.",
    };
    const profileEnc = await encryptAtRest(
      dataKey,
      initialProfile,
      `company_profiles:${practicumId}`,
    );
    const { error: cErr } = await admin.from("company_profiles").insert({
      practicum_id: practicumId,
      profile_enc: profileEnc,
    });
    if (cErr) throw cErr;

    const auditId = crypto.randomUUID();
    const auditRecord = {
      id: auditId,
      date: new Date().toISOString(),
      actor: ownerName,
      action: "Initialized",
      entity: "Practicum",
      record: "workspace",
      summary: "Seeded student owner workspace with encrypted storage.",
    };
    const { error: aErr } = await admin.from("audit_events").insert({
      id: auditId,
      practicum_id: practicumId,
      actor_id: userId,
      entity_hash: await hmacBlindIndex(blindKey, "audit_entity:Practicum"),
      payload_enc: await encryptAtRest(dataKey, auditRecord, `audit_events:${practicumId}`),
    });
    if (aErr) throw aErr;
  }

  console.log(`Seeded owner account (${ownerEmail}) for practicum ${practicumId}.`);
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
