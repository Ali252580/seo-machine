import { chromium } from "@playwright/test";
import { createServer } from "vite";
import tailwind from "@tailwindcss/vite";
import path from "node:path";
import assert from "node:assert/strict";

/** @type {Record<string, string>} */
const fixtures = {
  "/app.tsx": `import React from "react"; import { createRoot } from "react-dom/client"; import {QueryClient,QueryClientProvider} from "@tanstack/react-query"; import {ContentClusterMap} from "/src/client/features/content/ContentClusterMap.tsx"; import "/src/client/styles/app.css"; createRoot(document.querySelector("#root")).render(<QueryClientProvider client={new QueryClient()}><ContentClusterMap projectId="sample"/></QueryClientProvider>);`,
  "/link.tsx": `import React from 'react'; export const Link=({children,to,params,search,...rest})=><a href={to} {...rest}>{children}</a>;`,
  "/data.js": `export const getGscConnection=async()=>({connected:true,siteUrl:"sc-domain:garden.example"});
  export const getSerpAnalysis=async({data})=>{document.body.dataset.serpCalls=String(Number(document.body.dataset.serpCalls||0)+1);return {items:Array.from({length:10},(_,i)=>({rank:i+1,url:"https://result.example/"+(i<5?"shared":encodeURIComponent(data.keyword))+"/"+i}))}};
  export const getGa4Connection=async()=>null;
  export const getContentClusters=async()=>({clusters:[],pages:[],canManage:true});
  export const importClusterPages=async()=>({pages:[]});
  export const saveContentClusters=async({data})=>{document.body.dataset.savedUrl=data.clusters[0]?.pages[0]?.url;return data};
  const pages=["مرجع بام","هزینه ساخت","فهرست خدمات"].map((title,i)=>({url:"https://garden.example/"+["roof-garden","roof-garden/cost","services"][i],title,sources:i===2?["navigation"]:["gsc"],...(i===2?{}:{gsc:{start:"2026-10-01",end:"2026-10-28",terms:["روف گاردن"]}})}));
  export const discoverClusterPages=async({data})=>{document.body.dataset.lastSource=data.source;return data.source==="gsc" ? (data.search==="خالی" ? [pages[2]] : [pages[0],pages[2],pages[1]]) : [pages[2]];};`,
};
const server = await createServer({
  configFile: false,
  optimizeDeps: {
    include: [
      "react",
      "react/jsx-dev-runtime",
      "react-dom/client",
      "@tanstack/react-query",
      "lucide-react",
      "zod",
      "remeda",
    ],
  },
  cacheDir: ".vercel/discovery-smoke-cache",
  esbuild: { jsx: "automatic" },
  server: { host: "127.0.0.1", port: 0, hmr: false },
  resolve: {
    alias: [
      {
        find: /^@\/serverFunctions\/(contentClusters|gsc|ga4|keywords)$/,
        replacement: "/data.js",
      },
      { find: "@tanstack/react-router", replacement: "/link.tsx" },
      { find: "@", replacement: path.resolve("src") },
    ],
  },
  plugins: [
    tailwind(),
    {
      name: "discovery-fixture",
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
            '<html dir="rtl" lang="fa"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div><script type="module" src="/app.tsx"></script></html>',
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
  for (const width of [320, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    await page.goto(server.resolvedUrls.local[0]);
    const section = page.locator("#cluster-discovery");
    await section.getByRole("combobox").selectOption("gsc");
    await section.getByText("sc-domain:garden.example").waitFor();
    const run = section.getByRole("button", {
      name: "پیدا کردن صفحات دیده‌شده در گوگل",
    });
    await run.click();
    await section.getByText(/۲ صفحهٔ یکتا از سرچ کنسول/).waitFor();
    await section.getByText(/نیازمند بررسی هم‌پوشانی/).click();
    assert.equal(await section.locator("details[open] li a").count(), 2);
    await section
      .getByRole("button", { name: "انتخاب به‌عنوان پیلار" })
      .first()
      .click();
    await section
      .getByText(/پیشنهاد برای «مرجع بام».*زیر مسیر پیلار/)
      .waitFor();
    await section
      .getByRole("button", { name: "افزودن به کلاستر" })
      .nth(1)
      .click();
    await section.getByRole("link", { name: "بررسی و ذخیرهٔ گروه" }).click();
    await page
      .getByText("بررسی دقیق ارتباط با نتایج گوگل", { exact: true })
      .click();
    await page
      .getByLabel("صفحهٔ مورد مقایسه", { exact: true })
      .selectOption("https://garden.example/roof-garden/cost");
    assert.equal(
      await page.evaluate(() => Number(document.body.dataset.serpCalls ?? 0)),
      0,
    );
    await page.getByRole("button", { name: "مقایسهٔ نتایج دو عبارت" }).click();
    await page.getByText("۵ نشانی مشترک", { exact: true }).waitFor();
    assert.equal(
      await page.evaluate(() => Number(document.body.dataset.serpCalls)),
      2,
    );
    await page.getByRole("button", { name: "ذخیرهٔ گروه در نقشه" }).click();
    await page.waitForFunction(
      () =>
        document.body.dataset.savedUrl ===
        "https://garden.example/roof-garden/cost",
    );
    await page
      .locator(".cluster-diagram")
      .getByText("سرچ کنسول", { exact: true })
      .waitFor();
    if (!(await section.evaluate((el) => el.hasAttribute("open"))))
      await section.locator(":scope > summary").click();
    await section.getByRole("textbox").fill("خالی");
    await run.click();
    await section.getByText(/۰ صفحهٔ یکتا از سرچ کنسول/).waitFor();
    await section.getByRole("button", { name: "بررسی نقشهٔ سایت" }).click();
    await section.getByText("۱ صفحهٔ یکتا پیدا شد.").waitFor();
    assert.equal(
      await page.evaluate(() => document.body.dataset.lastSource),
      "sitemap",
    );
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.close();
    console.log("Passed cluster discovery flow at", width);
  }
} finally {
  await browser?.close();
  await server.close();
}
