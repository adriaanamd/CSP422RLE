import { expect, test } from "@playwright/test";

const HARNESS_URL = "http://127.0.0.1:54321";
const OWNER_EMAIL = process.env.TEST_OWNER_EMAIL ?? "owner@ojt.test";
const OWNER_PASSWORD = process.env.TEST_OWNER_PASSWORD ?? "OwnerTest123!";

test.beforeEach(async ({ request }) => {
  const res = await request.post(`${HARNESS_URL}/__test__/reset`);
  expect(res.ok()).toBeTruthy();
});

test("network transport uses AES-256-GCM envelopes with zero direct DB queries", async ({
  page,
}) => {
  const capturedRequests: { url: string; body: string }[] = [];
  const capturedResponses: { url: string; body: string }[] = [];

  page.on("request", (req) => {
    if (req.url().includes("/functions/v1/")) {
      capturedRequests.push({ url: req.url(), body: req.postData() ?? "" });
    }
    expect(req.url()).not.toContain("/rest/v1/");
    expect(req.url()).not.toContain("/auth/v1/");
    expect(req.url()).not.toContain("/storage/v1/");
  });

  page.on("response", async (res) => {
    if (res.url().includes("/functions/v1/") && !res.url().endsWith("/transport-handshake")) {
      try {
        capturedResponses.push({ url: res.url(), body: await res.text() });
      } catch {
        // Ignore aborted responses on navigation.
      }
    }
  });

  await page.goto("/login");
  await page.getByLabel("Email").fill(OWNER_EMAIL);
  await page.getByLabel("Password").fill(OWNER_PASSWORD);
  await page.getByRole("button", { name: "Sign in to workspace" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  const apiRequests = capturedRequests.filter(
    (entry) => !entry.url.endsWith("/transport-handshake"),
  );
  expect(apiRequests.length).toBeGreaterThanOrEqual(2);

  for (const req of apiRequests) {
    const parsed = JSON.parse(req.body) as { v: number; alg: string; iv: string; ct: string };
    expect(parsed.v).toBe(1);
    expect(parsed.alg).toBe("AES-256-GCM");
    expect(parsed.iv.length).toBeGreaterThan(10);
    expect(parsed.ct.length).toBeGreaterThan(16);
    expect(req.body).not.toContain(OWNER_EMAIL);
    expect(req.body).not.toContain(OWNER_PASSWORD);
  }

  expect(capturedResponses.length).toBeGreaterThanOrEqual(2);
  for (const res of capturedResponses) {
    const parsed = JSON.parse(res.body) as { v: number; alg: string; iv: string; ct: string };
    expect(parsed.v).toBe(1);
    expect(parsed.alg).toBe("AES-256-GCM");
    expect(res.body).not.toContain("Adriaan M. Dimate");
    expect(res.body).not.toContain(OWNER_EMAIL);
  }
});

test("database and storage objects at rest are hashed or AES-256-GCM encrypted", async ({
  request,
}) => {
  const inspectRes = await request.get(`${HARNESS_URL}/__test__/inspect`);
  expect(inspectRes.ok()).toBeTruthy();
  const snapshot = (await inspectRes.json()) as {
    tables: Record<string, Record<string, unknown>[]>;
  };

  const serialized = JSON.stringify(snapshot.tables);
  expect(serialized).not.toContain(OWNER_EMAIL);
  expect(serialized).not.toContain(OWNER_PASSWORD);
  expect(serialized).not.toContain("Adriaan M. Dimate");
  expect(serialized).not.toContain("Bachelor of Science in Computer Science");

  const profile = snapshot.tables.profiles[0];
  expect(String(profile.email_enc)).toMatch(/^v1\./);
  expect(String(profile.display_name_enc)).toMatch(/^v1\./);
  expect(String(profile.password_hash)).toMatch(/^pbkdf2_sha256\$310000\$/);
  expect(String(profile.email_hash)).toMatch(/^[0-9a-f]{64}$/);
});
