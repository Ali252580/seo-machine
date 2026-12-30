import { chromium } from "@playwright/test";
import { createServer } from "vite";
import assert from "node:assert/strict";
import path from "node:path";

/**
 * @param {Record<string,unknown>} mod
 * @returns {mod is typeof import("../src/server/features/reports/searchSnapshot")}
 */
function isSnapshotModule(mod) {
  return (
    typeof mod.buildSearchSnapshot === "function" &&
    typeof mod.snapshotPeriods === "function"
  );
}

// Render the real saved document and exercise the real card with a local
// transport. No project credentials, Google requests or report writes.
/** @type {Record<string, string>} */
const fixtures = {
  "/app.tsx": `import React from "react";import {createRoot} from "react-dom/client";import {QueryClient,QueryClientProvider} from "@tanstack/react-query";import {SearchSnapshotCard} from "/src/client/features/reports/SearchSnapshotCard.tsx";createRoot(document.querySelector("main")).render(<QueryClientProvider client={new QueryClient()}><SearchSnapshotCard projectId="demo"/></QueryClientProvider>);`,
  "/reports.js": `export const reportsQueryKey=id=>["reports",id];export const createSearchSnapshot=async({data})=>{document.body.dataset.lastInput=JSON.stringify(data);return {state:document.body.dataset.state,reportId:"saved"};};`,
  "/link.tsx": `import React from "react";export const Link=({to,params,children})=><a href={to.replace("$projectId",params.projectId).replace("$reportId",params.reportId??"")}>{children}</a>;`,
};
const server = await createServer({
  configFile: false,
  cacheDir: ".vercel/report-snapshot-smoke",
  esbuild: { jsx: "automatic" },
  server: { host: "127.0.0.1", port: 0, hmr: false },
  optimizeDeps: {
    include: [
      "react",
      "react/jsx-dev-runtime",
      "react-dom/client",
      "@tanstack/react-query",
      "lucide-react",
    ],
  },
  resolve: {
    alias: [
      { find: "@/serverFunctions/reports", replacement: "/reports.js" },
      { find: /^\.\/shared$/, replacement: "/reports.js" },
      { find: "@tanstack/react-router", replacement: "/link.tsx" },
      { find: "@", replacement: path.resolve("src") },
    ],
  },
  plugins: [
    {
      name: "snapshot-fixture",
      resolveId(id) {
        if (id in fixtures) return id;
      },
      load(id) {
        return fixtures[id];
      },
      configureServer(s) {
        s.middlewares.use((req, res, next) => {
          if (req.url !== "/") return next();
          res.setHeader("Content-Type", "text/html");
          res.end(
            '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><main></main><script type="module" src="/app.tsx"></script></html>',
          );
        });
      },
    },
  ],
});
let browser;
try {
  await server.listen();
  const snapshot = await server.ssrLoadModule(
    "/src/server/features/reports/searchSnapshot.ts",
  );
  assert.ok(isSnapshotModule(snapshot));
  const { buildSearchSnapshot, snapshotPeriods } = snapshot;
  const row = { clicks: 4, impressions: 32, ctr: 0.125, position: 9 };
  const report = buildSearchSnapshot({
    site: "sc-domain:example.org",
    periods: snapshotPeriods(28),
    current: [row],
    previous: [],
    queryPages: [
      {
        ...row,
        keys: ["عبارت نمونه", "https://example.org/" + "a".repeat(220)],
      },
    ],
  });
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
  await page.goto(server.resolvedUrls.local[0]);
  const button = page.getByRole("button", { name: "ساخت گزارش" });
  for (const [state, target] of [
    ["connect", "تنظیمات اتصال گوگل"],
    ["empty", "گزارشی ذخیره نشد"],
    ["created", "گزارش ذخیره شد"],
    ["existing", "این بازه و کشور قبلاً ذخیره شده"],
  ]) {
    await page.evaluate((s) => (document.body.dataset.state = s), state);
    await page.getByRole("combobox", { name: /بازهٔ گزارش/ }).selectOption("7");
    await button.click();
    await page.getByText(target, { exact: false }).first().waitFor();
    assert.deepEqual(
      JSON.parse(await page.evaluate(() => document.body.dataset.lastInput)),
      {
        projectId: "demo",
        days: 7,
        country: "irn",
      },
    );
  }
  assert.equal(
    await page
      .getByRole("link", { name: "مشاهدهٔ گزارش" })
      .getAttribute("href"),
    "/p/demo/reports/saved",
  );
  assert.ok(report);
  await page.setContent(report.html);
  assert.equal(await page.locator("tbody tr").count(), 4);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.ok((await page.pdf({ format: "A4" })).length > 1000);
  console.log(
    "Passed snapshot creation states, mobile report layout and PDF rendering.",
  );
} finally {
  await browser?.close();
  await server.close();
}
