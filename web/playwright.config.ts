import { defineConfig } from "@playwright/test";

const configuredBaseURL = (process.env.PLAYWRIGHT_BASE_URL || "").trim();
const baseURL = configuredBaseURL.length > 0 ? configuredBaseURL : "http://localhost:3000";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [["list"]],
  webServer: {
    command: "npm run dev",
    url: baseURL,
    reuseExistingServer: true,
    timeout: 120000,
  },
  use: {
    baseURL,
    trace: "on-first-retry",
  },
});
