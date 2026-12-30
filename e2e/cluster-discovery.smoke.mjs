import { chromium } from "@playwright/test";
import { renderWorkspace, replay, inspect } from "./render-workspace.mjs";
import path from "node:path";
import assert from "node:assert/strict";

/** @type {Record<string, string>} */
const fixtures = {
  "/app.tsx": `import React from "react"; import { createRoot } from "react-dom/client"; import {QueryClient,QueryClientProvider} from "@tanstack/react-query"; import {ContentClusterMap} from "/src/client/features/content/ContentClusterMap.tsx"; import "/src/client/styles/app.css"; createRoot(document.querySelector("#root")).render(<QueryClientProvider client={new QueryClient()}><ContentClusterMap projectId="sample"/></QueryClientProvider>);`,
  "/link.tsx": `import React from 'react'; export const Link=({children,to,params,search,...rest})=><a href={to} {...rest}>{children}</a>;`,
  "/data.js": `export const getProjectContext=async()=>({missingSections:[],sections:[]}),getKeywordPlans=async()=>({plans:[]}),getClusterGoogleIdeas=async()=>[];export const getGscConnection=async()=>({connected:true,siteUrl:"sc-domain:garden.example"});
  export const getSerpAnalysis=async({data})=>{document.body.dataset.serpCalls=String(Number(document.body.dataset.serpCalls||0)+1);return {items:Array.from({length:10},(_,i)=>({rank:i+1,url:"https://result.example/"+(i<5?"shared":encodeURIComponent(data.keyword))+"/"+i}))}};
  export const getGa4Connection=async()=>null;
  export const getContentClusters=async()=>({domain:window.replay&&localStorage.getItem("test-groups")?.includes(window.replay.group.pillar.url)?new URL(window.replay.group.pillar.url).hostname:"garden.example",clusters:JSON.parse(localStorage.getItem("test-groups")||"[]"),pages:[],canManage:true});
  export const importClusterPages=async()=>({pages:[]});
  export const saveContentClusters=async({data})=>{localStorage.setItem("test-groups",JSON.stringify(data.clusters));document.body.dataset.savedUrl=data.clusters[0]?.pages[0]?.url;return {...data,status:"saved"}};
  const pages=["روف گاردن","هزینه ساخت روف گاردن","فهرست خدمات"].map((title,i)=>({url:"https://garden.example/"+["roof-garden","roof-garden/cost","services"][i],title,sources:i===2?["navigation"]:["gsc"],...(i===2?{}:{gsc:{start:"2026-10-01",end:"2026-10-28",terms:["روف گاردن"]}})}));
  export const discoverClusterPages=async({data})=>{document.body.dataset.lastSource=data.source;return data.source==="gsc" ? (data.search==="خالی" ? [pages[2]] : [pages[0],pages[2],pages[1]]) : [pages[2]];};`,
};
const serve = await renderWorkspace(fixtures, [
  {
    find: /^@\/serverFunctions\/.+$/,
    replacement: "/data.js",
  },
  { find: "@tanstack/react-router", replacement: "/link.tsx" },
  { find: "@", replacement: path.resolve("src") },
]);
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  for (const width of [320, 390, 1280]) {
    /** @type {import("@playwright/test").Page} */
    const page = await browser.newPage({
      isMobile: true,
      hasTouch: true,
      viewport: { width, height: 800 },
    });
    page.setDefaultTimeout(7500);
    await page.goto(await serve(page));
    await page.getByText("تنظیمات اختیاری").click();
    await page.getByText("ورود صفحات و فایل", { exact: true }).click();
    const section = page.locator("#cluster-builder");
    await section.getByRole("combobox").selectOption("gsc");
    await section.getByText("sc-domain:garden.example").waitFor();
    const run = section.getByRole("button", {
      name: "دریافت صفحات از گوگل",
    });
    await run.click();
    await section.getByText(/۲ صفحهٔ یکتا از سرچ کنسول/).waitFor();
    await inspect(page, "discovery");
    await section.getByText(/نیازمند بررسی هم‌پوشانی/).click();
    assert.equal(await section.locator("details[open] li a").count(), 2);
    await section
      .getByRole("button", { name: "انتخاب به‌عنوان پیلار" })
      .first()
      .click();
    await section.getByText("پیلار · روف گاردن", { exact: true }).waitFor();
    await section
      .locator("li")
      .filter({ hasText: "هزینه ساخت روف گاردن" })
      .getByRole("button", { name: "افزودن به کلاستر" })
      .click();
    await page.getByText("مقایسه در گوگل", { exact: true }).click();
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
    await page.getByText("گروه‌های موضوعی", { exact: true }).waitFor();
    await page.reload();
    await page.getByText("گروه‌های موضوعی", { exact: true }).waitFor();
    await page.getByText("تنظیمات اختیاری").click();
    await page.getByText("ورود صفحات و فایل", { exact: true }).click();
    await section.getByRole("combobox").selectOption("gsc");
    await section
      .getByPlaceholder("عنوان یا نشانی صفحه (اختیاری)")
      .fill("خالی");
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
    if (replay) {
      await page.evaluate(
        (group) => localStorage.setItem("test-groups", JSON.stringify([group])),
        replay.group,
      );
      await page.reload();
      const region = page.getByRole("region", { name: "مرور گروه‌های موضوعی" });
      await region.getByRole("button", { name: /صفحات \(/ }).tap();
      for (const item of [replay.group.pillar, ...replay.group.pages])
        await region
          .getByText(item.title, { exact: true })
          .filter({ visible: true })
          .first()
          .waitFor();
      await region
        .getByText(replay.group.pages[0].title, { exact: true })
        .filter({ visible: true })
        .first()
        .evaluate((el) => el.scrollIntoView({ block: "start" }));
      await inspect(page, "saved-pillar");
      await region.getByRole("button", { name: "اصلاح گروه" }).tap();
      await section.scrollIntoViewIfNeeded();
      await inspect(page, "edit-pillar");
      await page.getByRole("button", { name: "ذخیرهٔ گروه در نقشه" }).tap();
      await page.waitForFunction(() => !!document.body.dataset.savedUrl);
      await page.reload();
      await region.getByRole("button", { name: /صفحات \(/ }).tap();
      const urls = await region
        .locator("li a[target=_blank]:visible")
        .evaluateAll((links) => links.map((a) => a.getAttribute("href") ?? ""));
      const expected = [replay.group.pillar, ...replay.group.pages].map((p) =>
        decodeURI(p.url),
      );
      assert.equal(urls.length, expected.length);
      assert.deepEqual(new Set(urls.map(decodeURI)), new Set(expected));
    }
    await page.close();
    console.log("Passed cluster discovery flow at", width);
  }
} finally {
  await browser?.close();
}
