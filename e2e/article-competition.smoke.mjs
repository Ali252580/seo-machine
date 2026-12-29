import { chromium } from "@playwright/test";
import { createServer } from "vite";
import assert from "node:assert/strict";
import path from "node:path";

// Exercise the actual editor state machine without credentials, paid searches or CMS writes.
const site = "https://garden.example";
/** @type {Record<string, string>} */
const fixtures = {
  "/app.tsx": `import React from "react"; import { createRoot } from "react-dom/client"; import {QueryClient,QueryClientProvider} from "@tanstack/react-query"; import {ProjectContentEditor} from "/src/client/features/content/ProjectContentEditor.tsx"; const target=new URLSearchParams(location.search).get("page") || undefined; createRoot(document.querySelector("#root")).render(<QueryClientProvider client={new QueryClient()}><ProjectContentEditor projectId="sample" targetPage={target} blog={!target} draftId="topic-garden" suggestedTitle="راهنمای آبیاری بام سبز" suggestedKeyword="بام سبز"/></QueryClientProvider>);`,
  "/link.tsx": `import React from "react"; export const Link=({children,search,...rest})=><a href={"?"+new URLSearchParams(search??{})}>{children}</a>;`,
  "/data.js": `const base="https://garden.example";const pages=["service","guide"].map((p,i)=>({url:base+"/"+p,title:i?"راهنمای بام سبز":"سفارش بام سبز"}));
  export const useSamAccess=()=>({});export const useProjectMarket=()=>({domain:"garden.example"});
  export const getWordPressStatus=async()=>({canManage:false,connection:null});export const saveWordPressDraft=async()=>{throw Error("unexpected CMS write")};
  export const researchContentTarget=async({data})=>({wordpressChecked:false,pages:[],existingPage:data.targetPage?{url:data.targetPage,title:"راهنمای بام",text:"PRIMARY EVIDENCE"}:null,searchConsole:{status:"not_connected"},analytics:{status:"not_connected"},rankTracking:{status:"not_tracked"},clusterPlan:null,internalLinks:[]});
  export const checkTopicCoverage=async()=>({checked:true,gscStatus:"not_connected",metrics:[],pages});
  export const getSerpAnalysis=async()=>{document.body.dataset.searches=String(Number(document.body.dataset.searches||0)+1);return {items:[{url:base+"/new-result",title:"نتیجه تازه",description:""}]}};
  export const readArticleReferences=async()=>({attempted:1,references:[{url:"https://garden.edu/guide",title:"Garden research",reason:"Academic",excerpt:"Reference excerpt for winter irrigation."}]}); export const readMergeSource=async({data})=>{document.body.dataset.primary=data.primary;document.body.dataset.source=data.source;return {title:"محتوای دوم",text:"SECONDARY EVIDENCE"}};
  export const createSamSession=async()=>({id:"test"});export const sendSamVercelMessage=async({data})=>{document.body.dataset.promptText=data.text;return {generation:{skills:["seo-content"]},assistantMessage:{content:"<h2>عنوان نمونه</h2><p>متن آزمایشی</p>"}}};`,
  "/presentation.js": `export const ArticleResearchSummary=()=>null,ArticleClusterSummary=()=>null,WritingPagePicker=()=>null,ArticlePreview=()=>null,ArticleTextEditor=()=>null,ArticleMediaPanel=()=>null,ContentEditorHeader=()=>null;`,
};
const server = await createServer({
  configFile: false,
  cacheDir: ".vercel/article-competition-test",
  esbuild: { jsx: "automatic" },
  server: { host: "127.0.0.1", port: 0, hmr: false },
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
  resolve: {
    alias: [
      {
        find: /^@\/serverFunctions\/(contentResearch|keywords|sam|samVercel|wordpress)$/,
        replacement: "/data.js",
      },
      {
        find: /^@\/client\/features\/(sam\/useSamAccess|projects\/useProjectMarket)$/,
        replacement: "/data.js",
      },
      {
        find: /^(?:\.\/|@\/client\/features\/content\/)(ArticleResearchSummary|ArticleClusterSummary|WritingPagePicker|ArticlePreview|ArticleTextEditor|ArticleMediaPanel|ContentEditorHeader)$/,
        replacement: "/presentation.js",
      },
      { find: "@tanstack/react-router", replacement: "/link.tsx" },
      { find: "@", replacement: path.resolve("src") },
    ],
  },
  plugins: [
    {
      name: "article-test",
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
            '<html lang="fa" dir="rtl"><meta charset="utf-8"><div id="root"></div><script type="module" src="/app.tsx"></script></html>',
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
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(30000);
  page.setDefaultNavigationTimeout(90000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const home = server.resolvedUrls.local[0];
  /** @param {string} name */
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto(home);
  await button("بررسی موضوع").click();
  await page.getByText(/سرچ کنسول متصل نیست/).waitFor();
  assert.equal(await button("تولید پیش‌نویس با SAM").count(), 0);
  await page
    .getByLabel("مقالهٔ جدید چه پرسش متفاوتی را پاسخ می‌دهد؟")
    .fill("این راهنما به نیاز آبیاری در زمستان می‌پردازد.");
  const approve = button("صفحات را بررسی کردم؛ هدف مقاله متفاوت است");
  await approve.click();
  await button("تولید پیش‌نویس با SAM").click();
  await page.getByRole("link", { name: "نتیجه تازه" }).waitFor();
  assert.equal(
    await page.evaluate(() => document.body.dataset.promptText),
    undefined,
  );
  await approve.click();
  await button("تولید پیش‌نویس با SAM").click();
  await page.waitForFunction(() =>
    document.body.dataset.promptText?.includes("آبیاری در زمستان"),
  );
  assert.equal(
    await page.evaluate(() => Number(document.body.dataset.searches)),
    1,
  );
  assert.ok(
    await page.evaluate(() =>
      document.body.dataset.promptText?.includes(
        "Reference excerpt for winter irrigation.",
      ),
    ),
  );
  await page.getByText(/منابع خوانده‌شده برای این پیش‌نویس/).click();
  await page.getByRole("link", { name: "Garden research" }).waitFor();

  await page.goto(home + "?page=" + encodeURIComponent(site + "/guide"));
  await button("بررسی موضوع").click();
  await button("انتخاب به‌عنوان منبع ادغام").click();
  await button("ساخت پیش‌نویس ادغام").click();
  await page.getByRole("heading", { name: "چک‌لیست انتشار ادغام" }).waitFor();
  const result = await page.evaluate(() => ({
    prompt: document.body.dataset.promptText,
    merge: {
      primary: document.body.dataset.primary,
      source: document.body.dataset.source,
    },
  }));
  assert.equal(result.merge.source, site + "/service");
  assert.equal(result.merge.primary, site + "/guide");
  assert.ok(
    result.prompt?.includes("PRIMARY EVIDENCE") &&
      result.prompt.includes("SECONDARY EVIDENCE"),
  );
  await page.reload();
  await page.getByRole("heading", { name: "چک‌لیست انتشار ادغام" }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Passed distinct intent, newly discovered rival, cached search and persisted merge handoff.",
  );
} finally {
  await browser?.close();
  await server.close();
}
