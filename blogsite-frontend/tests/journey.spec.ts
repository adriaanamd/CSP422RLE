import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { dateOffset, localValue, toUTC } from "../src/lib/dates";
import { gross, net, validateDay } from "../src/features/attendance/rules";
import type { Day, Profile } from "../src/types/domain";
import { csv, makePdf, reportTypes, type Report } from "../src/features/reports/export";

const HARNESS_URL = "http://127.0.0.1:54321";
const OWNER_EMAIL = process.env.TEST_OWNER_EMAIL ?? "owner@ojt.test";
const OWNER_PASSWORD = process.env.TEST_OWNER_PASSWORD ?? "OwnerTest123!";

test.beforeEach(async ({ request }) => {
  const res = await request.post(`${HARNESS_URL}/__test__/reset`);
  expect(res.ok()).toBeTruthy();
});

async function login(page: Page, email = OWNER_EMAIL, password = OWNER_PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in to workspace" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

async function inviteAndRegisterAdviser(
  page: Page,
  adviserEmail = "teacher@example.test",
  adviserPass = "DemoPass123!",
) {
  await login(page);
  await page.goto("/dashboard/settings/adviser");
  await page.getByLabel("Adviser email").fill(adviserEmail);
  await page.getByRole("button", { name: "Generate invitation" }).click();
  const href = await page.getByLabel("Invitation link").inputValue();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto(href);
  await page.getByLabel("Email", { exact: true }).fill(adviserEmail);
  await page.getByLabel("Full name").fill("Prof. Kenneth Bautista");
  await page.getByLabel("Password", { exact: true }).fill(adviserPass);
  await page.getByLabel("Confirm password").fill(adviserPass);
  await page.getByRole("button", { name: "Create adviser account" }).click();
  await expect(page.getByRole("heading", { name: "Practicum monitoring" })).toBeVisible();
  return href;
}

test("public routes, draft visibility, theme and mobile layout", async ({ page }) => {
  await login(page);
  await page.goto("/dashboard/vlog/new");
  await page.getByLabel("Title", { exact: true }).fill("The Art of Debugging");
  await page.getByLabel("Excerpt").fill("Asking better questions during debugging sessions.");
  await page.getByLabel("Markdown content").fill("## Debugging\n\nNarrow it down step by step.");
  await page.getByLabel("Publication status").selectOption("Published");
  await page.getByRole("button", { name: "Save post", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard\/vlog$/);

  await page.goto("/dashboard/vlog/new");
  await page.getByLabel("Title", { exact: true }).fill("Keeping a Learning Log");
  await page.getByLabel("Excerpt").fill("Private draft entry about daily learning logs.");
  await page.getByLabel("Markdown content").fill("## Draft\n\nNot published yet.");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL(/\/dashboard\/vlog$/);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Learning by doing." })).toBeVisible();
  await expect(page.getByText("Credited hours")).toHaveCount(0);
  await page.getByRole("link", { name: "Explore the vlog" }).click();
  await page.getByRole("textbox", { name: "Search posts" }).fill("Debugging");
  await expect(page.getByRole("heading", { name: "The Art of Debugging" })).toBeVisible();
  await page.goto("/vlog/keeping-a-learning-log");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Switch to light theme" })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
});

test("protected pages and adviser read-only controls", async ({ page }) => {
  await page.goto("/dashboard/ledger");
  await expect(page).toHaveURL(/\/login$/);

  await login(page);
  await page.getByRole("button", { name: "Time In", exact: true }).click();
  await page
    .getByLabel("Evidence file", { exact: true })
    .setInputFiles("public/journal/debug.webp");
  await expect(page.getByText(/Compressed:.*Reduction:/)).toBeVisible();
  await page.getByRole("button", { name: "Confirm time in" }).click();
  await expect(page.getByText("Time In saved.")).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);

  await inviteAndRegisterAdviser(page);
  await expect(page.getByRole("button", { name: "Time In" })).toHaveCount(0);
  await page.goto("/dashboard/vlog");
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.getByRole("link", { name: "Details" }).first().click();
  await expect(page.getByRole("button", { name: "Correct record" })).toHaveCount(0);
  await page.getByRole("button", { name: "Clock-in evidence" }).click();
  await expect(page.getByRole("img", { name: /Clock in evidence/ })).toBeVisible();
});

test("settings validation, persistence, A4 and long PDF and CSV exports", async ({ page }) => {
  await login(page);
  await page.goto("/dashboard/settings/company");
  await expect(page.getByLabel("Student name")).toHaveCount(0);
  await expect(page.getByLabel("Practicum adviser")).toHaveCount(0);
  await page.getByLabel("Required training hours").fill("0");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Review the highlighted fields before saving.")).toBeVisible();
  await page.getByLabel("Required training hours").fill("420");
  await page.getByLabel("Company name").fill("Example Training Studio");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Practicum settings saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Company name")).toHaveValue("Example Training Studio");

  await page.goto("/dashboard/settings/account");
  await page.getByLabel("Student ID").fill("2022-00123");
  await page.getByLabel("Section").fill("CS-4A");
  await page.getByRole("button", { name: "Save student profile" }).click();
  await expect(page.getByText("Student profile saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Student ID")).toHaveValue("2022-00123");
  await expect(page.getByLabel("Section")).toHaveValue("CS-4A");

  await page.goto("/dashboard/reports");
  await expect(page.getByText("Example Training Studio")).toBeVisible();
  for (const size of ["a4", "long"]) {
    await page.getByLabel("Paper size").selectOption(size);
    const [pdf] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download PDF" }).click(),
    ]);
    expect((await readFile((await pdf.path())!)).subarray(0, 5).toString()).toBe("%PDF-");
  }
  const [csvDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download CSV" }).click(),
  ]);
  expect((await readFile((await csvDownload.path())!)).toString()).toContain(
    "Example Training Studio",
  );
});

test("clock workflow requires evidence, compresses it and requires noon choice", async ({
  page,
  request,
}) => {
  await login(page);
  await page.getByRole("button", { name: "Time In", exact: true }).click();
  await page.getByRole("button", { name: "Confirm time in" }).click();
  await expect(page.getByText("Valid clock evidence is required before confirming.")).toBeVisible();
  await page
    .getByLabel("Evidence file", { exact: true })
    .setInputFiles({ name: "bad.png", mimeType: "image/png", buffer: Buffer.from("not an image") });
  await expect(page.getByText(/cannot be decoded/)).toBeVisible();
  await page
    .getByLabel("Evidence file", { exact: true })
    .setInputFiles("public/journal/debug.webp");
  await expect(page.getByText(/Compressed:.*Reduction:/)).toBeVisible();
  await page.getByRole("button", { name: "Confirm time in" }).click();
  await expect(page.getByText("Time In saved.")).toBeVisible();
  await page.getByRole("link", { name: "Details" }).first().click();
  await page.getByRole("button", { name: "Correct record" }).click();
  const earlier = new Date(Date.now() - 3 * 3600000);
  await page.getByLabel("Reported time in (Manila)").fill(localValue(earlier));
  await page.getByLabel("Correction reason").fill("Set an earlier time for the demonstration.");
  await page.getByRole("button", { name: "Confirm correct attendance" }).click();
  await expect(page.getByText("Correct attendance saved.")).toBeVisible();
  await page.getByRole("button", { name: "Time Out", exact: true }).click();
  await page
    .getByLabel("Evidence file", { exact: true })
    .setInputFiles("public/journal/reflection.webp");
  await expect(page.getByText(/Compressed:.*Reduction:/)).toBeVisible();
  await page.getByRole("button", { name: "Confirm time out" }).click();
  await expect(page.getByText("Select Yes or No for the noon break.")).toBeVisible();
  await page.getByRole("radio", { name: "Yes", exact: true }).check();
  await expect(page.getByLabel("Noon break (minutes)")).toHaveValue("60");
  await page.getByRole("radio", { name: "No", exact: true }).check();
  await expect(page.getByLabel("Noon break (minutes)")).toHaveCount(0);
  await page.getByRole("button", { name: "Confirm time out" }).click();
  await expect(page.getByText("Time Out saved.")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Clock-out evidence" }).click();
  await expect(page.getByRole("img", { name: /Clock out evidence/ })).toBeVisible();

  const inspect = (await (await request.get(`${HARNESS_URL}/__test__/inspect`)).json()) as {
    buckets: Record<string, { headerHex: string }[]>;
  };
  expect(inspect.buckets["clock-evidence"].length).toBeGreaterThanOrEqual(2);
  for (const obj of inspect.buckets["clock-evidence"]) {
    // Verify AES-256-GCM "OJT1" encrypted binary envelope at rest
    expect(obj.headerHex.startsWith("4f4a5431")).toBeTruthy();
  }
});

test("invitation is email-bound, single use and grants monitoring only", async ({ page }) => {
  await login(page);
  await page.goto("/dashboard/settings/adviser");
  await page.getByLabel("Practicum adviser").fill("Prof. Kenneth Bautista");
  await page.getByLabel("Adviser email").fill("teacher@example.test");
  await page.getByRole("button", { name: "Generate invitation" }).click();
  const href = await page.getByLabel("Invitation link").inputValue();
  const [emailDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download email HTML" }).click(),
  ]);
  const emailHtml = (await readFile((await emailDownload.path())!)).toString();
  expect(emailHtml).toContain("Prof. Kenneth Bautista");
  expect(emailHtml).toContain("teacher@example.test");
  expect(emailHtml).toContain(href);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto(href);
  await page.getByLabel("Email", { exact: true }).fill("wrong@example.test");
  await page.getByLabel("Full name").fill("Prof. Kenneth Bautista");
  await page.getByLabel("Password", { exact: true }).fill("DemoPass123!");
  await page.getByLabel("Confirm password").fill("DemoPass123!");
  await page.getByRole("button", { name: "Create adviser account" }).click();
  await expect(
    page.getByText("Use the email address named in your active invitation."),
  ).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill("teacher@example.test");
  await page.getByRole("button", { name: "Create adviser account" }).click();
  await expect(page.getByRole("heading", { name: "Practicum monitoring" })).toBeVisible();
  await page.goto(href);
  await expect(page.getByText(/An active invitation link is required/)).toBeVisible();
});

test("CMS creates, publishes, pins and archives an entry", async ({ page }) => {
  await login(page);
  await page.goto("/dashboard/vlog/new");
  await expect(page.getByLabel("Publication status")).toHaveValue("Draft");
  await page.getByRole("button", { name: "Save post", exact: true }).click();
  await expect(page.getByText("Enter a title with at least 3 characters.")).toBeVisible();
  await page.getByLabel("Title", { exact: true }).fill("A demonstration entry");
  await page.getByLabel("Excerpt").fill("A realistic excerpt for our new sample post.");
  await page
    .getByLabel("Markdown content")
    .fill("## What I learned\n\nWe tested the journal workflow.");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL(/\/dashboard\/vlog$/);
  await page.goto("/vlog/a-demonstration-entry");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await page.goto("/dashboard/vlog");
  const entry = page.locator("article").filter({ hasText: "A demonstration entry" });
  await entry.getByRole("button", { name: "Publish", exact: true }).click();
  await entry.getByRole("button", { name: "Pin", exact: true }).click();
  await page.goto("/vlog/a-demonstration-entry");
  await expect(page.getByRole("heading", { name: "What I learned" })).toBeVisible();
  await page.goto("/dashboard/vlog");
  await entry.getByRole("button", { name: "Archive", exact: true }).click();
  await page.goto("/vlog/a-demonstration-entry");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("integer-minute calculations, overnight sessions and overlap checks", () => {
  const date = dateOffset(-3),
    next = dateOffset(-2);
  const d: Day = {
    id: "1",
    date,
    inAt: toUTC(date + "T08:00"),
    outAt: toUTC(date + "T17:00"),
    noon: true,
    breakMinutes: 60,
    other: 0,
    credited: 0,
    status: "Pending reconciliation",
  };
  expect(gross(d)).toBe(540);
  expect(net(d)).toBe(480);
  expect(net({ ...d, noon: false, breakMinutes: 0 })).toBe(540);
  const overnight = { ...d, inAt: toUTC(date + "T22:00"), outAt: toUTC(next + "T06:00") };
  expect(() => validateDay(overnight, [])).not.toThrow();
  expect(() => validateDay({ ...d, breakMinutes: 540 }, [])).toThrow(/Breaks/);
  expect(() =>
    validateDay(overnight, [
      { ...d, id: "2", date: next, inAt: toUTC(next + "T05:00"), outAt: toUTC(next + "T10:00") },
    ]),
  ).toThrow(/overlaps/);
});

test("reports produce consistent totals and physical paper dimensions", async () => {
  const days: Day[] = Array.from({ length: 10 }, (_, i) => {
    const date = dateOffset(-i - 1);
    return {
      id: `day-${i}`,
      date,
      inAt: toUTC(`${date}T08:00`),
      outAt: toUTC(`${date}T17:00`),
      noon: true,
      breakMinutes: 60,
      other: 0,
      credited: 480,
      status: "Credited",
      reference: "Signed DTR",
    };
  });

  const profile: Profile = {
    company: "Example Company",
    logo: "",
    address: "Olongapo City",
    department: "Engineering",
    position: "Intern",
    supervisor: "Jane Doe",
    designation: "Lead",
    contact: "jane@example.test",
    start: days.at(-1)!.date,
    end: "",
    student: "Adriaan M. Dimate",
    studentId: "2023-0001",
    program: "BS Computer Science",
    section: "4A",
    adviser: "Prof. Kenneth V. Bautista",
    hours: 400,
    breakDefault: 60,
    dailyCap: 8,
    weekends: false,
    publicPlacement: "Internship journal placement summary.",
  };

  const r: Report = {
    type: reportTypes[0],
    paper: "a4",
    start: "",
    end: "",
    include: false,
    days,
    profile,
    generated: new Date().toISOString(),
  };
  expect(csv(r)).toContain('"80h 0m"');
  const a4 = await makePdf(r);
  expect(a4.internal.pageSize.getWidth()).toBeCloseTo(210, 1);
  expect(a4.internal.pageSize.getHeight()).toBeCloseTo(297, 1);
  const long = await makePdf({ ...r, paper: "long", include: true });
  expect(long.internal.pageSize.getWidth()).toBeCloseTo(215.9, 1);
  expect(long.internal.pageSize.getHeight()).toBeCloseTo(330.2, 1);
  expect(long.getNumberOfPages()).toBeGreaterThan(r.days.length);
});
