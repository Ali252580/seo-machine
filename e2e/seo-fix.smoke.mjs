import { chromium } from "@playwright/test";
import { renderWorkspace, inspect } from "./render-workspace.mjs";
import path from "node:path";
import assert from "node:assert/strict";
const serve = await renderWorkspace(
  {
    "/app.tsx": `import {createRoot} from "react-dom/client";import {QueryClient,QueryClientProvider} from "@tanstack/react-query";import {SeoFixes} from "@/client/features/projects/SeoFixes";import "@/client/styles/app.css";createRoot(document.querySelector("#root")).render(<QueryClientProvider client={new QueryClient()}><main className="p-3" dir="rtl"><SeoFixes projectId="demo"/></main></QueryClientProvider>)`,
    "/rpc.tsx": `import {propose,decide,verify,record} from "@/shared/seoFix"
export function Link({children}){return <span>{children}</span>}
const p=window.replay?.group.pillar??{title:"صفحه نمونه",url:"https://example.com/a"}
const original=new DOMParser().parseFromString(window.replay?.html??"<p>این یک متن آزمایشی برای بررسی رفتار برنامه در موبایل است.</p>","text/html").querySelector("p").textContent
const source={url:p.url,title:p.title,text:original}
const now=new Date().toISOString()
const replacement=window.replay?"روف گاردن یا بام سبز، فضایی برای کاشت گیاه روی پشت‌بام است. پیش از انتخاب گیاه باید ظرفیت باربری بام، آب‌بندی و مسیر خروج آب بررسی شود.":"بند پیشنهادی برای نمایش در آزمایش رابط کاربر."
let fix=propose({page:p.url,pageTitle:p.title,evidence:"متن صفحه",plan:{decision:"improve",rationale:"شفاف‌تر شدن تعریف",suggestedTitle:p.title+" | طراحی و اجرا",rewrite:{original,replacement}}},now,"a")
export async function getSeoFixes(){return {fixes:[fix],canManage:true,enabled:true}}
export async function updateSeoFix({data}){
const m={clicks:4,impressions:100,ctr:0.04,position:5}
if(data.action==="check")fix=fix.state==="draft"?verify(fix,{...source,title:fix.title,text:replacement},now):record(fix,{days:[7,14,30][fix.results.length],before:m,after:m},p.url)
else fix=decide(fix,data.action,"user",now,source)
return "ok"}`,
  },
  [
    { find: "@/serverFunctions/seoFix", replacement: "/rpc.tsx" },
    { find: "@tanstack/react-router", replacement: "/rpc.tsx" },
    { find: "@", replacement: path.resolve("src") },
  ],
);
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [320, 390, 1280]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      hasTouch: true,
    });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto(await serve(page));
    const approve = page.getByRole("button", { name: /تأیید و ساخت/ });
    await approve.waitFor();
    await inspect(page, "fix-review");
    await approve.tap();
    await page.getByText("دریافت اصلاح").waitFor();
    await inspect(page, "fix-draft");
    for (let i = 0; i < 4; i++) {
      await page.getByRole("button", { name: "بررسی دوباره" }).tap();
      if (!i) await page.getByText(/تغییر در/).waitFor();
      else if (i < 3)
        await page
          .locator("table")
          .nth(i - 1)
          .waitFor();
    }
    await page.locator("summary").filter({ hasText: "سوابق" }).tap();
    await page.getByText("سنجش کامل").waitFor();
    assert.equal(await page.locator("table").count(), 3);
    await inspect(page, "fix-done");
    assert.deepEqual(errors, []);
    console.log(width, await page.locator("article a").first().innerText());
    await page.close();
  }
} finally {
  await browser.close();
}
