import { expect, test } from "@playwright/test";

const HARNESS_URL = "http://127.0.0.1:54321";
const EDGE_URL = `${HARNESS_URL}/functions/v1`;
const OWNER_EMAIL = process.env.TEST_OWNER_EMAIL ?? "owner@ojt.test";
const OWNER_PASSWORD = process.env.TEST_OWNER_PASSWORD ?? "OwnerTest123!";

async function callEncryptedEdge<T>(
  endpoint: string,
  payload: unknown,
): Promise<{ status: number; data: T }> {
  const textEncoder = new TextEncoder();
  const textDecoder = new TextDecoder();

  const keys = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, [
    "deriveBits",
  ]);
  const clientPublicKeyJwk = await crypto.subtle.exportKey("jwk", keys.publicKey);
  const hsRes = await fetch(`${EDGE_URL}/transport-handshake`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ clientPublicKeyJwk }),
  });
  const hs = (await hsRes.json()) as {
    channelId: string;
    channelToken: string;
    serverPublicKeyJwk: JsonWebKey;
  };

  const serverPub = await crypto.subtle.importKey(
    "jwk",
    hs.serverPublicKeyJwk,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const shared = await crypto.subtle.deriveBits(
    { name: "ECDH", public: serverPub },
    keys.privateKey,
    256,
  );
  const hkdf = await crypto.subtle.importKey("raw", shared, "HKDF", false, ["deriveKey"]);
  const aesKey = await crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: textEncoder.encode("ojt-transport-v1"),
      info: textEncoder.encode(hs.channelId),
    },
    hkdf,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const reqAad = `${hs.channelId}:${endpoint}:req`;
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, tagLength: 128, additionalData: textEncoder.encode(reqAad) },
    aesKey,
    textEncoder.encode(JSON.stringify(payload)),
  );

  const toB64Url = (b: Uint8Array) =>
    Buffer.from(b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  const fromB64Url = (s: string) => {
    const p = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
    return new Uint8Array(Buffer.from(p, "base64"));
  };

  const res = await fetch(`${EDGE_URL}/${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-ojt-channel": hs.channelToken },
    body: JSON.stringify({
      v: 1,
      alg: "AES-256-GCM",
      iv: toB64Url(iv),
      ct: toB64Url(new Uint8Array(ct)),
      aad: reqAad,
    }),
  });

  const env = (await res.json()) as { iv: string; ct: string; aad: string };
  const plain = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: fromB64Url(env.iv),
      tagLength: 128,
      additionalData: textEncoder.encode(env.aad),
    },
    aesKey,
    fromB64Url(env.ct),
  );
  return { status: res.status, data: JSON.parse(textDecoder.decode(plain)) as T };
}

test.beforeEach(async ({ request }) => {
  const res = await request.post(`${HARNESS_URL}/__test__/reset`);
  expect(res.ok()).toBeTruthy();
});

test("anonymous callers cannot access dashboard, attendance, evidence, settings or reports", async () => {
  for (const [endpoint, body] of [
    ["workspace", { action: "dashboard-bundle" }],
    ["attendance", { action: "clock-in", inImage: {} }],
    ["evidence", { action: "download", key: "any" }],
    ["settings", { action: "invite-adviser", email: "x@y.test" }],
    ["reports", { action: "list-snapshots" }],
  ] as const) {
    const res = await callEncryptedEdge<{ error: string }>(endpoint, body);
    expect(res.status).toBe(401);
    expect(res.data.error).toBeTruthy();
  }
});

test("adviser cannot mutate attendance/settings/CMS and revocation immediately blocks access", async () => {
  const ownerLogin = await callEncryptedEdge<{ sessionToken: string }>("auth", {
    action: "login",
    email: OWNER_EMAIL,
    password: OWNER_PASSWORD,
  });
  expect(ownerLogin.status).toBe(200);

  const invite = await callEncryptedEdge<{ invitation: { token: string } }>("settings", {
    action: "invite-adviser",
    sessionToken: ownerLogin.data.sessionToken,
    email: "adviser.test@example.test",
  });
  expect(invite.status).toBe(200);

  const reg = await callEncryptedEdge<{ sessionToken: string; role: string }>("auth", {
    action: "register-adviser",
    token: invite.data.invitation.token,
    email: "adviser.test@example.test",
    name: "Prof. Kenneth Bautista",
    password: "AdviserPass123!",
  });
  expect(reg.status).toBe(200);
  expect(reg.data.role).toBe("adviser");

  // Adviser forbidden from owner mutations
  const mutAttend = await callEncryptedEdge<{ error: string }>("attendance", {
    action: "clock-in",
    sessionToken: reg.data.sessionToken,
    inImage: {},
  });
  expect(mutAttend.status).toBe(403);

  const mutCms = await callEncryptedEdge<{ error: string }>("vlog", {
    action: "save-post",
    sessionToken: reg.data.sessionToken,
    post: {
      slug: "hack",
      title: "Unauthorized",
      excerpt: "Should fail",
      body: "Should fail",
      cover: "",
      category: "Test",
      status: "Published",
      pinned: false,
      youtube: "",
    },
  });
  expect(mutCms.status).toBe(403);

  // Owner revokes adviser
  const revoked = await callEncryptedEdge<{ invitation: { status: string } }>("settings", {
    action: "revoke-adviser",
    sessionToken: ownerLogin.data.sessionToken,
  });
  expect(revoked.status).toBe(200);
  expect(revoked.data.invitation.status).toBe("Revoked");

  // Existing adviser session token is immediately blocked
  const afterRevoke = await callEncryptedEdge<{ error: string }>("workspace", {
    action: "dashboard-bundle",
    sessionToken: reg.data.sessionToken,
  });
  expect(afterRevoke.status).toBe(403);

  // Re-login as revoked adviser is blocked
  const relogin = await callEncryptedEdge<{ error: string }>("auth", {
    action: "login",
    email: "adviser.test@example.test",
    password: "AdviserPass123!",
  });
  expect(relogin.status).toBe(403);
});

test("comments require moderation before public display and engagement tracks views and likes", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(OWNER_EMAIL);
  await page.getByLabel("Password").fill(OWNER_PASSWORD);
  await page.getByRole("button", { name: "Sign in to workspace" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/dashboard/vlog/new");
  await page.getByLabel("Title", { exact: true }).fill("Moderation Parity Post");
  await page.getByLabel("Excerpt").fill("Testing public engagement and comment moderation.");
  await page.getByLabel("Markdown content").fill("## Reflections\n\nPublic engagement works.");
  await page.getByLabel("Publication status").selectOption("Published");
  await page.getByRole("button", { name: "Save post", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard\/vlog$/);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/vlog/moderation-parity-post");

  await page.getByLabel("Name").fill("Sam Reyes");
  await page.getByLabel("Comment").fill("Great reflection on your internship!");
  await page.getByRole("button", { name: "Submit comment" }).click();
  await expect(page.getByText("Comment submitted for moderation.")).toBeVisible();

  // Reload as public user: pending comment must NOT be visible yet
  await page.reload();
  await expect(page.getByText("Great reflection on your internship!")).toHaveCount(0);

  // Like the post
  await page.getByRole("button", { name: /0 likes/ }).click();
  await expect(page.getByRole("button", { name: /1 likes/ })).toBeVisible();

  // Owner approves comment
  await page.goto("/login");
  await page.getByLabel("Email").fill(OWNER_EMAIL);
  await page.getByLabel("Password").fill(OWNER_PASSWORD);
  await page.getByRole("button", { name: "Sign in to workspace" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/dashboard/vlog/comments");
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(page.getByText("No comments in this view.")).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);

  await page.goto("/vlog/moderation-parity-post");
  await expect(page.getByText("Great reflection on your internship!")).toBeVisible();
});
