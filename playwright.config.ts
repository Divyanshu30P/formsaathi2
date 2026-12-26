import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  timeout: 210000,
  workers: 1,
  expect: { timeout: 30000 },
  use: {
    actionTimeout: 30000,
    baseURL: "http://127.0.0.1:4173",
    viewport: { width: 1440, height: 960 },
    launchOptions: { executablePath: process.env.CHROMIUM },
  },
  webServer: {
    command: "node scripts/serve.mjs",
    port: 4173,
    reuseExistingServer: true,
  },
});
