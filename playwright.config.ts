import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:3101",
    actionTimeout: 5_000,
    navigationTimeout: 30_000,
    channel: process.env.PLAYWRIGHT_CHANNEL ?? "chrome",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    // Recording every local frame can starve the Vite server. Retain
    // screenshots and traces by default, and record video in CI or on demand.
    video:
      process.env.CI || process.env.PLAYWRIGHT_VIDEO === "1"
        ? "retain-on-failure"
        : "off",
  },
  webServer: {
    command:
      "node ./node_modules/vite/bin/vite.js dev --host 127.0.0.1 --strictPort --configLoader runner",
    env: {
      NODE_OPTIONS: "",
      AUTH_MODE: "local_noauth",
      VITE_E2E_DOMAIN_FIXTURES: "1",
      VITE_E2E_KEYWORD_FIXTURES: "1",
      PORT: "3101",
    },
    url: "http://127.0.0.1:3101",
    reuseExistingServer: false,
    timeout: 240_000,
  },
});
