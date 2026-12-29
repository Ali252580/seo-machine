import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

// Use the production gallery, download helper and form. Only the transport and analytics are simulated.
/** @type {Record<string, string>} */
const fixtures = {
  "/app.tsx": `import React,{useState} from "react";import {createRoot} from "react-dom/client";import {QueryClient,QueryClientProvider} from "@tanstack/react-query";import {ReportPresetGallery} from "/src/client/features/reports/ReportPresetGallery.tsx";import {ReportTemplateForm} from "/src/client/features/reports/ReportTemplateForm.tsx";function App(){const [d,set]=useState(null);return <><ReportPresetGallery remaining={location.search?0:10} onChoose={set}/>{d&&<ReportTemplateForm initialDraft={d} projectId="demo" onClose={()=>set(null)} onSaved={()=>set(null)}/>}</>}createRoot(document.querySelector("main")).render(<QueryClientProvider client={new QueryClient()}><App/></QueryClientProvider>);`,
  "/mock.js": `export function captureClientEvent(){};export async function saveReportTemplate({data}){document.body.dataset.name=data.name; document.body.dataset.projectId=data.projectId;return {ok:true,created:true,templateId:"sample"}}`,
};
const server = await createServer({
  configFile: false,
  cacheDir: ".vercel/preset-smoke",
  esbuild: { jsx: "automatic" },
  server: { host: "127.0.0.1", port: 0, hmr: false },
  optimizeDeps: {
    include: [
      "react",
      "react/jsx-dev-runtime",
      "react-dom/client",
      "@tanstack/react-form",
      "@tanstack/react-query",
      "lucide-react",
      "zod",
    ],
  },
  resolve: {
    alias: [
      { find: "@/serverFunctions/reportTemplates", replacement: "/mock.js" },
      { find: "@/client/lib/posthog", replacement: "/mock.js" },
      { find: "@", replacement: path.resolve("src") },
    ],
  },
  plugins: [
    {
      name: "preset-fixture",
      resolveId(id) {
        if (id in fixtures) return id;
      },
      load(id) {
        return fixtures[id];
      },
      configureServer(s) {
        s.middlewares.use((req, res, next) => {
          if (req.url?.split("?")[0] !== "/") return next();
          res.setHeader("Content-Type", "text/html");
          res.end(
            '<html dir="rtl" lang="fa"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><main></main><script type="module" src="/app.tsx"></script></html>',
          );
        });
      },
    },
  ],
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ viewport: { width: 375, height: 800 } });
  const url = server.resolvedUrls.local[0];
  await page.goto(url);
  const cards = page.getByRole("article");
  await cards.first().waitFor();
  assert.equal(await cards.count(), 3);
  for (let i = 0; i < 3; i++) {
    const card = cards.nth(i),
      name = await card.getByRole("heading").innerText();
    await card.locator("summary").click();
    assert.ok(
      (await card.getByRole("link").getAttribute("href")).startsWith(
        "https://",
      ),
    );
    await card.getByRole("button", { name: "تنظیم و ذخیره در پروژه" }).click();
    const dialog = page.getByRole("dialog");
    assert.equal(await dialog.getByLabel("نام قالب").inputValue(), name);
    await dialog.getByLabel("نام قالب").fill(name + " نمونه");
    await dialog.getByRole("button", { name: "ساخت قالب" }).click();
    await dialog.waitFor({ state: "hidden" });
    assert.equal(
      await page.evaluate(() => document.body.dataset.name),
      name + " نمونه",
    );
    assert.equal(
      await page.evaluate(() => document.body.dataset.projectId),
      "demo",
    );
    const downloading = page.waitForEvent("download");
    await card.getByRole("button", { name: "دانلود کاربرگ قابل چاپ" }).click();
    const download = await downloading;
    const html = await readFile(await download.path(), "utf8");
    const doc = await browser.newPage({
      viewport: { width: 375, height: 800 },
    });
    await doc.setContent(html);
    assert.equal(await doc.title(), name);
    await doc.getByRole("textbox").first().fill("آزمون");
    assert.ok(
      await doc.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.ok((await doc.pdf({ format: "A4" })).length > 1000);
    await doc.close();
  }
  await page.goto(url + "?full");
  await cards.first().waitFor();
  assert.ok(
    await cards
      .first()
      .getByRole("button", { name: "تنظیم و ذخیره در پروژه" })
      .isDisabled(),
  );
  assert.ok(
    await cards
      .first()
      .getByRole("button", { name: "دانلود کاربرگ قابل چاپ" })
      .isEnabled(),
  );
  console.log(
    "Three presets passed project customization, HTML download, mobile layout, PDF and capacity checks.",
  );
} finally {
  await browser?.close();
  await server.close();
}
