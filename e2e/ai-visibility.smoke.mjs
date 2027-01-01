import { z } from "zod";
import { chromium } from "@playwright/test";
import { build } from "vite";
import path from "node:path";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
// The integration test supplies two actual SQLite audit results via stdin.
process.env.NODE_ENV = "production";
const row = z.object({ id: z.string() }).passthrough();
const input = z
  .object({
    profile: z.unknown(),
    first: row,
    latest: row,
    drafts: z.unknown(),
  })
  .parse(JSON.parse(readFileSync(0, "utf8")));
const fixtures = {
  [path.resolve("app.tsx").replaceAll("\\", "/")]:
    `import {createRoot} from "react-dom/client";
import {QueryClient,QueryClientProvider} from "@tanstack/react-query";
import {Visibility} from "@/client/features/visibility/Visibility.tsx";
createRoot(document.querySelector("#root")).render(<QueryClientProvider client={new QueryClient()}><Visibility projectId="p"/></QueryClientProvider>);`,
  "/rpc.js": `const {profile,first,latest,drafts}= ${JSON.stringify(input)};
export const useSession=()=>({data:{user:{id:"u"}}});
let saved=false;
export const visibilityProposal=async()=>({source:"live",version:0,host:"example.com",profile:{...profile.profile,sources:[],excluded:0,pages:[{url:"https://example.com/roof",topic:"بام سبز",question:""}]}});
export const visibilityProfile=async()=>({current:saved?profile:null,manage:true,host:"example.com",suggestions:[]});
const runs=[];
export const previewVisibility=async()=>({drafts,latest:{id:"sample",at:first.report.at,urls:first.report.urls},previous:runs.map(r=>({id:r.id,at:r.report.at,version:1}))});
export const runVisibility=async()=>{const row=runs.length?latest:first;runs.unshift(row);return row};
export const readVisibility=async({data})=>runs.find(r=>r.id===data.id).report;
let checked=false;
export const readIdentityHistory=async()=>{
 const url="https://example.com/";
 const proof={url,identity:"valid",ids:[url+"#organization"],idConflict:false};
 const latest={url,source:checked?"live":"audit",at:first.report.at,proof:checked?proof:null};
 return [{latest,timeline:[latest],state:checked?"fixed":"pending"}];
};
export const checkIdentityPage=async()=>{checked=true;return {cached:false}};
export const exportVisibility=async()=>"";
export const visibilityTools=async()=>[];
export const saveVisibility=async()=>{saved=true;};`,
};
const result = await build({
  configFile: false,
  publicDir: false,
  logLevel: "error",
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    write: false,
    lib: { entry: "app.tsx", formats: ["iife"], name: "visibilityTest" },
  },
  esbuild: { jsx: "automatic", jsxDev: false },
  resolve: {
    alias: [
      { find: "@/serverFunctions/visibility", replacement: "/rpc.js" },
      { find: "@/lib/auth-client", replacement: "/rpc.js" },
      { find: "@", replacement: path.resolve("src") },
    ],
  },
  plugins: [
    {
      name: "visibility-fixture",
      resolveId(id) {
        if (id.endsWith("app.tsx")) return Object.keys(fixtures)[0];
        if (id.endsWith("rpc.js")) return "/rpc.js";
      },
      load(id) {
        return fixtures[id];
      },
    },
  ],
});
let browser;
try {
  const output = z.object({
    output: z.array(
      z.object({ type: z.string(), code: z.string().optional() }),
    ),
  });
  const files = z.union([output, z.array(output)]).parse(result);
  const bundle = (Array.isArray(files) ? files[0] : files).output.find(
    (item) => item.type === "chunk",
  )?.code;
  assert.ok(bundle);
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ serviceWorkers: "block" });
  const root = "http://127.0.0.1/";
  let external = 0;
  await page.route("**/*", (route) => {
    if (route.request().url() === root)
      return route.fulfill({
        contentType: "text/html",
        body: '<html dir="rtl" lang="fa"><div id="root"></div></html>',
      });
    external++;
    return route.abort();
  });
  page.setDefaultTimeout(12000);
  page.on("pageerror", (error) => console.error(error.message));
  await page.goto(root);
  await page.addScriptTag({ content: bundle });
  await page.getByRole("button", { name: "بررسی پیشنهاد برند" }).click();
  const edit = page.getByText("ویرایش اطلاعات (اختیاری)", { exact: true });
  await edit.click();
  const pages = page.getByRole("textbox", { name: /صفحات اولویت/ });
  assert.equal(await pages.inputValue(), "https://example.com/roof | بام سبز");
  await pages.fill("https://example.com/roof | بام سبز |  | ");
  await page.getByRole("button", { name: "تأیید نهایی و ذخیره" }).click();
  await page.getByRole("button", { name: "بررسی آمادگی سایت" }).press("Enter");
  await page.getByRole("heading", { name: /نام .*در سایت پیدا شد/ }).waitFor();
  await page.getByText(/۴ از ۵ خزنده/).waitFor();
  await page.getByRole("button", { name: "پیگیری اصلاح هویت برند" }).click();
  await page.getByRole("button", { name: "بررسی مستقیم صفحه" }).click();
  await page.getByText("اصلاح شد", { exact: true }).waitFor();
  await page.getByText("بررسی صفحه ذخیره شد.", { exact: true }).waitFor();
  await page.getByRole("button", { name: /پیش‌نویس خودکار اسکیما/ }).click();
  const draft = page.getByRole("region", { name: "پیش‌نویس‌های اسکیما" });
  await draft.getByRole("combobox").selectOption("https://example.com/about");
  await draft.getByText("نمایش کد JSON-LD").click();
  assert.match(await draft.locator("pre").innerText(), /AboutPage/);
  const file = page.waitForEvent("download");
  await draft.getByRole("button", { name: "دانلود کد", exact: true }).click();
  const pathToDraft = await (await file).path();
  assert.match(
    readFileSync(pathToDraft, "utf8"),
    /https:\/\/example.com\/about/,
  );
  const permissions = page.getByRole("region", {
    name: "مجوز دسترسی هوش مصنوعی",
  });
  assert.equal(
    await permissions.getByText("دسترسی مجاز", { exact: true }).count(),
    4,
  );
  assert.equal(
    await permissions
      .getByRole("listitem")
      .filter({ hasText: "ChatGPT Search" })
      .getByText(/محدود|مسدود/)
      .count(),
    1,
  );
  await permissions.getByRole("button", { name: /Perplexity/ }).click();
  await page
    .locator("#visibility-results")
    .filter({ hasText: "Perplexity" })
    .waitFor();
  assert.equal(
    await page.getByLabel("عامل", { exact: true }).inputValue(),
    "PerplexityBot",
  );
  const barrier = page.getByText(/مشاهده راه رفع/);
  await barrier.press("Enter");
  await page
    .getByText(/شاهد.*خط 2/)
    .first()
    .waitFor();
  await page.getByLabel("شدت").selectOption("critical");
  await page.getByRole("button", { name: "بررسی دوباره" }).click();
  const history = page.getByLabel(/تاریخچهٔ ممیزی/);
  await history.locator("option").nth(1).waitFor({ state: "attached" });
  await page.getByText(/مانع بحرانی/).waitFor({ state: "detached" });
  await page.getByText(/۵ از ۵ خزنده/).waitFor();
  assert.equal(
    await permissions.getByText("دسترسی مجاز", { exact: true }).count(),
    5,
  );
  assert.equal(await history.inputValue(), input.latest.id);
  await history.selectOption(input.first.id);
  await permissions
    .getByRole("listitem")
    .filter({ hasText: "ChatGPT Search" })
    .getByText("مسدود")
    .waitFor();
  await page.getByText(/مانع بحرانی/).waitFor();
  await barrier.waitFor();
  await page.getByRole("button", { name: "اطلاعات برند", exact: true }).click();
  if (!(await pages.isVisible())) await edit.click();
  await pages.waitFor();
  assert.equal(external, 0);
} finally {
  await browser?.close();
}
