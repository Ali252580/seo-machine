import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  testMatch: "writing-fixture.spec.ts",
  timeout: 120000,
  expect: { timeout: 15000 },
  workers: 1,
  outputDir: "test-results/writing",
  use: {
    actionTimeout: 10000,
    channel: "chrome",
    screenshot: "only-on-failure",
  },
});
