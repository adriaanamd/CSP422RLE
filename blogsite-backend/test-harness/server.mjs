import http from "node:http";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("npm:@supabase/supabase-js")) {
      return nextResolve("@supabase/supabase-js", context);
    }
    return nextResolve(specifier, context);
  },
});

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const functionsRoot = path.resolve(__dirname, "../supabase/functions");

function ensureTestEnv() {
  const defaults = {
    SUPABASE_URL: "http://127.0.0.1:54321",
    SUPABASE_ANON_KEY: "test-anon-key",
    SUPABASE_SERVICE_ROLE_KEY: "test-service-role-key",
    DATA_ENCRYPTION_KEY: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    TRANSPORT_SEAL_KEY: "abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789",
    BLIND_INDEX_KEY: "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210",
    ALLOWED_ORIGINS: "http://localhost:4173,http://localhost:8443,http://127.0.0.1:4173",
  };
  for (const [key, value] of Object.entries(defaults)) {
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

ensureTestEnv();

const { encryptAtRest, hashPassword, hmacBlindIndex } = await import(
  pathToFileURL(path.join(functionsRoot, "_shared/crypto.ts")).href
);

function createMemoryStore() {
  return {
    authUsers: new Map(), // userId -> { id, email, password, user_metadata }
    sessions: new Map(), // accessToken -> { userId, refreshToken }
    tables: {
      profiles: [],
      practicums: [],
      practicum_members: [],
      invitations: [],
      company_profiles: [],
      attendance_days: [],
      clock_evidence: [],
      attendance_revisions: [],
      reconciliation_records: [],
      posts: [],
      post_media: [],
      comments: [],
      reactions: [],
      post_views: [],
      video_plays: [],
      audit_events: [],
      report_snapshots: [],
      rate_limits: [],
    },
    buckets: {
      "clock-evidence": new Map(),
      "vlog-media": new Map(),
    },
  };
}

let db = createMemoryStore();

async function seedTestOwner() {
  const email = (process.env.TEST_OWNER_EMAIL || "owner@ojt.test").toLowerCase();
  const password = process.env.TEST_OWNER_PASSWORD || "OwnerTest123!";
  const name = "Adriaan M. Dimate";
  const userId = "11111111-1111-4111-8111-111111111111";
  const practicumId = "22222222-2222-4222-8222-222222222222";

  db.authUsers.set(userId, {
    id: userId,
    email,
    password,
    user_metadata: { display_name: name },
  });

  db.tables.profiles.push({
    user_id: userId,
    email_hash: await hmacBlindIndex(email),
    email_enc: await encryptAtRest(email, `profiles:${userId}:email`),
    display_name_enc: await encryptAtRest(name, `profiles:${userId}:display_name`),
    password_hash: await hashPassword(password),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  db.tables.practicums.push({
    id: practicumId,
    owner_id: userId,
    timezone_enc: await encryptAtRest("Asia/Manila", `practicums:${practicumId}:tz`),
    config_enc: await encryptAtRest(
      { targetMinutes: 24000, breakDefault: 60, dailyCap: 8, weekends: false },
      `practicums:${practicumId}:config`,
    ),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  db.tables.practicum_members.push({
    id: crypto.randomUUID(),
    practicum_id: practicumId,
    user_id: userId,
    role: "student",
    status: "active",
    invited_by: userId,
    created_at: new Date().toISOString(),
    revoked_at: null,
  });

  db.tables.company_profiles.push({
    practicum_id: practicumId,
    profile_enc: await encryptAtRest(
      {
        company: "",
        logo: "",
        address: "",
        department: "",
        position: "Software Development Intern",
        supervisor: "",
        designation: "",
        contact: "",
        start: "",
        end: "",
        student: name,
        studentId: "",
        program: "Bachelor of Science in Computer Science",
        section: "",
        adviser: "Prof. Kenneth V. Bautista",
        hours: 400,
        breakDefault: 60,
        dailyCap: 8,
        weekends: false,
        publicPlacement:
          "An internship journal documenting practical software engineering work, lessons learned, and weekly reflections.",
      },
      `company_profiles:${practicumId}`,
    ),
    logo_object_key: null,
    letterhead_enc: null,
    updated_at: new Date().toISOString(),
  });

  const auditId = crypto.randomUUID();
  db.tables.audit_events.push({
    id: auditId,
    practicum_id: practicumId,
    actor_id: userId,
    entity_hash: await hmacBlindIndex("audit_entity:Practicum"),
    payload_enc: await encryptAtRest(
      {
        id: auditId,
        date: new Date().toISOString(),
        actor: name,
        action: "Initialized",
        entity: "Practicum",
        record: "workspace",
        summary: "Initialized encrypted owner workspace.",
      },
      `audit_events:${practicumId}`,
    ),
    created_at: new Date().toISOString(),
  });
}

await seedTestOwner();

function createQueryBuilder(tableName) {
  const filters = [];
  let orderSpec = null;
  let limitCount = null;
  let op = "select";
  let payload = null;
  let conflictKey = null;

  const builder = {
    select() {
      return builder;
    },
    insert(rows) {
      op = "insert";
      payload = Array.isArray(rows) ? rows : [rows];
      return builder;
    },
    upsert(rows, opts) {
      op = "upsert";
      payload = Array.isArray(rows) ? rows : [rows];
      conflictKey = opts?.onConflict ?? "id";
      return builder;
    },
    update(vals) {
      op = "update";
      payload = vals;
      return builder;
    },
    delete() {
      op = "delete";
      return builder;
    },
    eq(col, val) {
      filters.push((row) => row[col] === val);
      return builder;
    },
    is(col, val) {
      filters.push((row) => (val === null ? row[col] === null || row[col] === undefined : row[col] === val));
      return builder;
    },
    in(col, vals) {
      const set = new Set(vals);
      filters.push((row) => set.has(row[col]));
      return builder;
    },
    order(col, opts) {
      orderSpec = { col, ascending: opts?.ascending !== false };
      return builder;
    },
    limit(n) {
      limitCount = n;
      return builder;
    },
    async maybeSingle() {
      const res = await exec();
      if (res.error) return res;
      return { data: res.data?.[0] ?? null, error: null };
    },
    async single() {
      const res = await exec();
      if (res.error) return res;
      if (!res.data?.length) {
        return { data: null, error: { message: `Row not found in ${tableName}` } };
      }
      return { data: res.data[0], error: null };
    },
    then(resolve, reject) {
      return exec().then(resolve, reject);
    },
  };

  async function exec() {
    const rows = db.tables[tableName];
    if (!rows) {
      return { data: null, error: { message: `Unknown table ${tableName}` } };
    }
    const now = new Date().toISOString();

    if (op === "insert") {
      const inserted = payload.map((item) => ({
        id: item.id ?? crypto.randomUUID(),
        created_at: item.created_at ?? now,
        updated_at: item.updated_at ?? now,
        ...item,
      }));
      rows.push(...inserted);
      return { data: inserted, error: null };
    }

    if (op === "upsert") {
      const keys = conflictKey.split(",").map((k) => k.trim());
      const out = [];
      for (const item of payload) {
        const idx = rows.findIndex((existing) => keys.every((k) => existing[k] === item[k]));
        if (idx >= 0) {
          rows[idx] = { ...rows[idx], ...item, updated_at: now };
          out.push(rows[idx]);
        } else {
          const next = { id: item.id ?? crypto.randomUUID(), created_at: now, updated_at: now, ...item };
          rows.push(next);
          out.push(next);
        }
      }
      return { data: out, error: null };
    }

    if (op === "update") {
      const updated = [];
      for (let i = 0; i < rows.length; i += 1) {
        if (filters.every((fn) => fn(rows[i]))) {
          rows[i] = { ...rows[i], ...payload, updated_at: now };
          updated.push(rows[i]);
        }
      }
      return { data: updated, error: null };
    }

    if (op === "delete") {
      const kept = [];
      const removed = [];
      for (const row of rows) {
        if (filters.every((fn) => fn(row))) {
          removed.push(row);
        } else {
          kept.push(row);
        }
      }
      db.tables[tableName] = kept;
      if (tableName === "posts") {
        const removedIds = new Set(removed.map((r) => r.id));
        db.tables.comments = db.tables.comments.filter((c) => !removedIds.has(c.post_id));
        db.tables.reactions = db.tables.reactions.filter((r) => !removedIds.has(r.post_id));
        db.tables.post_views = db.tables.post_views.filter((v) => !removedIds.has(v.post_id));
        db.tables.video_plays = db.tables.video_plays.filter((p) => !removedIds.has(p.post_id));
      }
      return { data: removed, error: null };
    }

    let result = rows.filter((row) => filters.every((fn) => fn(row)));
    if (orderSpec) {
      const { col, ascending } = orderSpec;
      result = [...result].sort((a, b) => {
        const cmp = String(a[col] ?? "").localeCompare(String(b[col] ?? ""));
        return ascending ? cmp : -cmp;
      });
    }
    if (limitCount !== null) {
      result = result.slice(0, limitCount);
    }
    return { data: result, error: null };
  }

  return builder;
}

function createMemorySupabaseClient() {
  return {
    auth: {
      admin: {
        async createUser({ email, password, user_metadata }) {
          for (const u of db.authUsers.values()) {
            if (u.email === email.toLowerCase()) {
              return { data: { user: null }, error: { message: "User already exists" } };
            }
          }
          const user = { id: crypto.randomUUID(), email: email.toLowerCase(), password, user_metadata };
          db.authUsers.set(user.id, user);
          return { data: { user }, error: null };
        },
        async updateUserById(id, attrs) {
          const u = db.authUsers.get(id);
          if (!u) return { data: { user: null }, error: { message: "User not found" } };
          if (attrs.password) u.password = attrs.password;
          return { data: { user: u }, error: null };
        },
      },
      async signInWithPassword({ email, password }) {
        const normalized = email.toLowerCase();
        const user = [...db.authUsers.values()].find(
          (u) => u.email === normalized && u.password === password,
        );
        if (!user) {
          return { data: { user: null, session: null }, error: { message: "Invalid credentials" } };
        }
        const access_token = `tok_${crypto.randomUUID()}`;
        const refresh_token = `ref_${crypto.randomUUID()}`;
        db.sessions.set(access_token, { userId: user.id, refreshToken: refresh_token });
        return {
          data: {
            user,
            session: { access_token, refresh_token },
          },
          error: null,
        };
      },
      async getUser(accessToken) {
        const sess = db.sessions.get(accessToken);
        if (!sess) return { data: { user: null }, error: { message: "Invalid token" } };
        const user = db.authUsers.get(sess.userId);
        return user
          ? { data: { user }, error: null }
          : { data: { user: null }, error: { message: "User missing" } };
      },
      async refreshSession({ refresh_token }) {
        const entry = [...db.sessions.entries()].find(([, v]) => v.refreshToken === refresh_token);
        if (!entry) return { data: { user: null, session: null }, error: { message: "Invalid refresh" } };
        const user = db.authUsers.get(entry[1].userId);
        const access_token = `tok_${crypto.randomUUID()}`;
        db.sessions.set(access_token, { userId: user.id, refreshToken: refresh_token });
        return { data: { user, session: { access_token, refresh_token } }, error: null };
      },
    },
    from(table) {
      return createQueryBuilder(table);
    },
    storage: {
      from(bucketName) {
        const bucket = db.buckets[bucketName];
        return {
          async upload(key, arrayBuffer) {
            bucket.set(key, new Uint8Array(arrayBuffer));
            return { data: { path: key }, error: null };
          },
          async download(key) {
            const bytes = bucket.get(key);
            if (!bytes) return { data: null, error: { message: "Not found" } };
            return {
              data: new Blob([bytes], { type: "application/octet-stream" }),
              error: null,
            };
          },
          async list(folder, opts) {
            const search = opts?.search ?? "";
            const prefix = folder ? `${folder}/` : "";
            const names = [];
            for (const key of bucket.keys()) {
              if (key.startsWith(prefix)) {
                const name = key.slice(prefix.length);
                if (!search || name === search) {
                  names.push({ name });
                }
              }
            }
            return { data: names, error: null };
          },
          async remove(keys) {
            for (const k of keys) bucket.delete(k);
            return { data: keys, error: null };
          },
        };
      },
    },
    async rpc(name, args) {
      if (name === "increment_rate_limit") {
        const now = Date.now();
        const cutoff = now - args.p_window_seconds * 1000;
        let row = db.tables.rate_limits.find((r) => r.bucket_hash === args.p_bucket_hash);
        if (!row) {
          row = { bucket_hash: args.p_bucket_hash, window_start: now, hit_count: 1 };
          db.tables.rate_limits.push(row);
        } else if (row.window_start < cutoff) {
          row.window_start = now;
          row.hit_count = 1;
        } else {
          row.hit_count += 1;
        }
        return {
          data: [{ allowed: row.hit_count <= args.p_max_hits, hit_count: row.hit_count }],
          error: null,
        };
      }

      if (name === "consume_invitation_atomic") {
        const invite = db.tables.invitations.find((i) => i.token_hash === args.p_token_hash);
        if (!invite || invite.status !== "Pending" || invite.used_at || invite.revoked_at) {
          return { data: null, error: { message: "Invitation no longer available" } };
        }
        if (Date.parse(invite.expires_at) <= Date.now()) {
          return { data: null, error: { message: "Invitation expired" } };
        }
        if (invite.email_hash !== args.p_email_hash) {
          return { data: null, error: { message: "Invitation email mismatch" } };
        }
        invite.status = "Accepted";
        invite.used_at = new Date().toISOString();

        const profIdx = db.tables.profiles.findIndex((p) => p.user_id === args.p_user_id);
        const profRow = {
          user_id: args.p_user_id,
          email_hash: args.p_email_hash,
          email_enc: args.p_email_enc,
          display_name_enc: args.p_display_name_enc,
          password_hash: args.p_password_hash,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        if (profIdx >= 0) db.tables.profiles[profIdx] = profRow;
        else db.tables.profiles.push(profRow);

        const memIdx = db.tables.practicum_members.findIndex(
          (m) => m.practicum_id === invite.practicum_id && m.user_id === args.p_user_id,
        );
        const memRow = {
          id: memIdx >= 0 ? db.tables.practicum_members[memIdx].id : crypto.randomUUID(),
          practicum_id: invite.practicum_id,
          user_id: args.p_user_id,
          role: "adviser",
          status: "active",
          invited_by: invite.created_by,
          created_at: new Date().toISOString(),
          revoked_at: null,
        };
        if (memIdx >= 0) db.tables.practicum_members[memIdx] = memRow;
        else db.tables.practicum_members.push(memRow);

        return { data: invite.practicum_id, error: null };
      }

      if (name === "finalize_attendance_atomic") {
        const now = new Date().toISOString();
        let nextVersion = 1;
        if (args.p_expected_version === null) {
          const dup = db.tables.attendance_days.some(
            (d) => d.practicum_id === args.p_practicum_id && d.work_date_hash === args.p_work_date_hash,
          );
          if (dup) {
            return { data: null, error: { message: "There is already a record for this work date." } };
          }
          db.tables.attendance_days.push({
            id: args.p_day_id,
            practicum_id: args.p_practicum_id,
            work_date_hash: args.p_work_date_hash,
            payload_enc: args.p_payload_enc,
            version: 1,
            created_at: now,
            updated_at: now,
          });
        } else {
          const day = db.tables.attendance_days.find(
            (d) =>
              d.id === args.p_day_id &&
              d.practicum_id === args.p_practicum_id &&
              d.version === args.p_expected_version,
          );
          if (!day) {
            return { data: null, error: { message: "This record changed. Reopen it and try again." } };
          }
          day.work_date_hash = args.p_work_date_hash;
          day.payload_enc = args.p_payload_enc;
          day.version += 1;
          day.updated_at = now;
          nextVersion = day.version;
        }

        for (const item of args.p_evidence_rows ?? []) {
          db.tables.clock_evidence.push({
            id: item.id,
            practicum_id: args.p_practicum_id,
            attendance_day_id: args.p_day_id,
            event_type: item.event_type,
            object_key: item.object_key,
            checksum_sha256: item.checksum_sha256,
            revision: item.revision,
            payload_enc: item.payload_enc,
            created_at: now,
          });
        }

        if (args.p_revision_payload_enc) {
          db.tables.attendance_revisions.push({
            id: crypto.randomUUID(),
            practicum_id: args.p_practicum_id,
            attendance_day_id: args.p_day_id,
            actor_id: args.p_actor_id,
            payload_enc: args.p_revision_payload_enc,
            created_at: now,
          });
        }

        if (args.p_reconciliation_payload_enc) {
          db.tables.reconciliation_records.push({
            id: crypto.randomUUID(),
            practicum_id: args.p_practicum_id,
            attendance_day_id: args.p_day_id,
            actor_id: args.p_actor_id,
            payload_enc: args.p_reconciliation_payload_enc,
            created_at: now,
          });
        }

        if (args.p_audit_payload_enc && args.p_audit_entity_hash) {
          db.tables.audit_events.push({
            id: crypto.randomUUID(),
            practicum_id: args.p_practicum_id,
            actor_id: args.p_actor_id,
            entity_hash: args.p_audit_entity_hash,
            payload_enc: args.p_audit_payload_enc,
            created_at: now,
          });
        }

        return { data: nextVersion, error: null };
      }

      return { data: null, error: { message: `Unknown RPC ${name}` } };
    },
  };
}

globalThis.__OJT_SUPABASE_OVERRIDE__ = {
  createServiceClient: createMemorySupabaseClient,
  createAuthClient: createMemorySupabaseClient,
};

const handlers = {
  "transport-handshake": (
    await import(pathToFileURL(path.join(functionsRoot, "transport-handshake/index.ts")).href)
  ).handler,
  auth: (await import(pathToFileURL(path.join(functionsRoot, "auth/index.ts")).href)).handler,
  workspace: (await import(pathToFileURL(path.join(functionsRoot, "workspace/index.ts")).href))
    .handler,
  attendance: (await import(pathToFileURL(path.join(functionsRoot, "attendance/index.ts")).href))
    .handler,
  evidence: (await import(pathToFileURL(path.join(functionsRoot, "evidence/index.ts")).href))
    .handler,
  settings: (await import(pathToFileURL(path.join(functionsRoot, "settings/index.ts")).href))
    .handler,
  vlog: (await import(pathToFileURL(path.join(functionsRoot, "vlog/index.ts")).href)).handler,
  reports: (await import(pathToFileURL(path.join(functionsRoot, "reports/index.ts")).href))
    .handler,
};

const port = Number(process.env.EDGE_HARNESS_PORT || 54321);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);

  if (url.pathname === "/__test__/inspect" && req.method === "GET") {
    const bucketSummary = {};
    for (const [name, map] of Object.entries(db.buckets)) {
      bucketSummary[name] = [...map.entries()].map(([k, v]) => ({
        key: k,
        headerHex: Buffer.from(v.subarray(0, 8)).toString("hex"),
        bytes: v.length,
      }));
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ tables: db.tables, buckets: bucketSummary }));
    return;
  }

  if (url.pathname === "/__test__/reset" && req.method === "POST") {
    db = createMemoryStore();
    await seedTestOwner();
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  const match = url.pathname.match(/^\/functions\/v1\/([a-z0-9-]+)$/);
  if (!match || !handlers[match[1]]) {
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Edge function not found" }));
    return;
  }

  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const bodyBuffer = Buffer.concat(chunks);
  const webHeaders = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (Array.isArray(v)) {
      webHeaders.set(k, v.join(", "));
    } else if (typeof v === "string") {
      webHeaders.set(k, v);
    }
  }

  const webReq = new Request(url.toString(), {
    method: req.method,
    headers: webHeaders,
    body: req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS" ? undefined : bodyBuffer,
  });

  const webRes = await handlers[match[1]](webReq);
  const outHeaders = {};
  webRes.headers.forEach((value, key) => {
    outHeaders[key] = value;
  });
  res.writeHead(webRes.status, outHeaders);
  const arr = new Uint8Array(await webRes.arrayBuffer());
  res.end(arr);
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Edge Function test harness listening on http://127.0.0.1:${port}`);
});
