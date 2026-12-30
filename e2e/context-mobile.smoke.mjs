import { chromium } from "@playwright/test";
import { renderWorkspace, inspect } from "./render-workspace.mjs";
import path from "node:path";
import assert from "node:assert/strict";
const serve = await renderWorkspace(
  {
    "/app.tsx": `import {createRoot} from "react-dom/client";import {QueryClient,QueryClientProvider} from "@tanstack/react-query";import {ProjectContextPage} from "@/client/features/projects/project-context/ProjectContextPage";import "@/client/styles/app.css";createRoot(document.querySelector("#root")).render(<QueryClientProvider client={new QueryClient()}><div dir="rtl" className="bg-base-200/60 h-screen overflow-auto p-3"><div className="mx-auto max-w-6xl"><ProjectContextPage projectId="demo"/></div></div></QueryClientProvider>)`,
    "/rpc.tsx": `const context={sections:[{key:"business_overview",content:"طراحی و اجرای بام سبز و تراس",updatedBy:"user",updatedAt:"1"},{key:"positioning",content:"بازدید اولیه رایگان است",updatedBy:"user",updatedAt:"1"}],profile:{updated:Date.now(),pages:[],fields:[{key:"positioning",conflict:true,version:"1",summary:"بازدید فقط در تهران رایگان است",sources:[{url:"https://example.com",title:"معرفی خدمات",quote:"بازدید در تهران"}],question:"بازدید رایگان شامل کدام شهرهاست؟",choices:["تهران","همهٔ شهرها"]},{key:"current_goal",summary:"افزایش درخواست مشاوره",sources:[],choices:[]}]},keyPages:[],competitors:[],customSections:[],researchLog:[]};
export const getProjectContext=async()=>context,getBrain=async()=>({domain:"example.com",total:0}), getImportantPages=async()=>({connected:false}),Link=({children,className})=><a href="#" className={className}>{children}</a>;
export async function updateProjectContext({data}){let u=data.updates[0];context.sections.push({key:u.section,content:u.content,updatedBy:"user",updatedAt:"2"});return {...context}} `,
    "/stub.js": "export const RevisionReview=()=>null,revisionInput=()=>null",
  },
  [
    { find: /^@\/serverFunctions\/.+$/, replacement: "/rpc.tsx" },
    { find: "@tanstack/react-router", replacement: "/rpc.tsx" },
    { find: "../../content/RevisionReview", replacement: "/stub.js" },
    { find: "@", replacement: path.resolve("src") },
  ],
);
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [320, 390, 1280]) {
    /** @type {import("@playwright/test").Page} */
    const page = await browser.newPage({
      isMobile: true,
      hasTouch: true,
      viewport: { width, height: 960 },
    });
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(await serve(page));

    /** @param {RegExp} name */
    const btn = (name) => page.getByRole("button", { name });
    await btn(/حفظ پاسخ قبلی/).waitFor();
    await inspect(page, "context");
    await btn(/انتخاب متن سایت/).tap();
    await page.getByRole("textbox").fill("تهران و کرج");
    await btn(/هدف فعلی/).tap();
    await btn(/جایگاه و مزیت/).tap();
    assert.equal(await page.getByRole("textbox").inputValue(), "تهران و کرج");
    await btn(/تأیید و ذخیره/).tap();
    await page.getByText("۲ از ۴ تأیید شده").waitFor();
    for (const name of [
      /رقبا/,
      /صفحات کلیدی/,
      /سابقه و جزئیات/,
      /مشخصات سایت/,
    ]) {
      await page.locator("nav").getByRole("button", { name }).tap();
      await inspect(page, "tab" + name.source);
    }
    assert.deepEqual(errors, []);
    console.log("Passed", width);
    await page.close();
  }
} finally {
  await browser.close();
}
