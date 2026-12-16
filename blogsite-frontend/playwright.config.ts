import { defineConfig, devices } from "@playwright/test";

const provided = process.env.PLAYWRIGHT_BASE_URL;
const baseURL = provided ?? "http://localhost:4173";
const edgeUrl = process.env.VITE_EDGE_FUNCTIONS_URL ?? "http://127.0.0.1:54321/functions/v1";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  reporter: [["list"], ["html", { open: "never" }]],
  webServer: provided
    ? undefined
    : [
        {
          command: "node ../blogsite-backend/test-harness/server.mjs",
          url: "http://127.0.0.1:54321/__test__/inspect",
          reuseExistingServer: !process.env.CI,
        },
        {
          command: "pnpm dev --host localhost --port 4173 --strictPort",
          url: baseURL,
          reuseExistingServer: !process.env.CI,
          env: {
            VITE_EDGE_FUNCTIONS_URL: edgeUrl,
          },
        },
      ],
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    {
      name: "mobile",
      use: {
        ...devices["iPhone 13"],
        defaultBrowserType: "chromium",
      },
    },
  ],
});
