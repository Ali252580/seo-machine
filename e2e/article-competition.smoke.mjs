import { chromium } from "@playwright/test";
import { renderWorkspace, replay, inspect } from "./render-workspace.mjs";
import assert from "node:assert/strict";
import path from "node:path";

// Exercise the actual editor state machine without credentials, paid searches or CMS writes.
const site = replay
  ? new URL(replay.group.pillar.url).origin
  : "https://garden.example";
const guide = replay?.group.pillar.url ?? site + "/guide",
  service = replay?.group.pages[0].url ?? site + "/service";
/** @type {Record<string, string>} */
const fixtures = {
  "/app.tsx": `import "/src/client/styles/app.css";import React from "react"; import { createRoot } from "react-dom/client"; import {QueryClient,QueryClientProvider} from "@tanstack/react-query"; import {ProjectContentEditor} from "/src/client/features/content/ProjectContentEditor.tsx"; const target=new URLSearchParams(location.search).get("page") || undefined; createRoot(document.querySelector("#root")).render(<QueryClientProvider client={new QueryClient()}><ProjectContentEditor projectId="sample" targetPage={target} blog={!target} draftId="topic-garden" suggestedTitle={window.replay?.group.pillar.title??"راهنمای آبیاری بام سبز"} suggestedKeyword="بام سبز"/></QueryClientProvider>);`,
  "/link.tsx": `import React from "react"; export const Link=({children,search,...rest})=><a href={"?"+new URLSearchParams(search??{})}>{children}</a>;`,
  "/data.js": `export const getProjectContext=async()=>({missingSections:[],sections:[]}),getKeywordPlans=async()=>({plans:[]}),getClusterGoogleIdeas=async()=>[],getContentClusters=async()=>({clusters:[],pages:[]});const base=window.replay?new URL(window.replay.group.pillar.url).origin:"https://garden.example";const pages=window.replay?[window.replay.group.pages[0],window.replay.group.pillar]:["service","guide"].map((p,i)=>({url:base+"/"+p,title:i?"راهنمای بام سبز":"سفارش بام سبز"}));
  export const useSamAccess=()=>({});export const useProjectMarket=()=>({domain:new URL(base).hostname});
  export const getWordPressStatus=async()=>({canManage:false,connection:null});export const saveWordPressDraft=async()=>{throw Error("unexpected CMS write")};
  export const researchContentTarget=async({data})=>({wordpressChecked:false,pages:[],existingPage:data.targetPage?{url:data.targetPage,title:"راهنمای بام",text:"PRIMARY EVIDENCE"}:null,searchConsole:{status:"not_connected"},analytics:{status:"not_connected"},rankTracking:{status:"not_tracked"},clusterPlan:null,internalLinks:[]});
  export const checkTopicCoverage=async()=>({checked:true,gscStatus:"not_connected",metrics:[],pages});
  export const searchArticleEvidence=async()=>{document.body.dataset.searches=String(Number(document.body.dataset.searches||0)+1);return {source:"web",items:[{url:base+"/new-result",title:"نتیجه تازه",description:""}]}};
  export const readArticleReferences=async()=>({attempted:2,topics:[],references:[{url:"https://water.example/research",title:"Water",reason:"Academic",excerpt:"Winter water research"},{url:"https://garden.edu/guide",title:"Garden research",reason:"Academic",excerpt:"Reference excerpt for winter irrigation."}]}); export const readMergeSource=async({data})=>{document.body.dataset.primary=data.primary;document.body.dataset.source=data.source;return {title:"محتوای دوم",text:"SECONDARY EVIDENCE"}};
  export const draftResearchOutline=async()=>"طرح آزمایشی آبیاری در زمستان";export const createSamSession=async()=>({id:"test"});export const sendSamVercelMessage=async({data})=>{document.body.dataset.promptText=data.text;return {generation:{skills:["seo-content"]},assistantMessage:{content:window.replay?.html??"<h2>عنوان نمونه</h2><p>متن آزمایشی</p>"}}};`,
  "/presentation.js": `export const ArticleResearchSummary=()=>null,ArticleClusterSummary=()=>null,WritingPagePicker=()=>null,ArticlePreview=()=>null,ArticleTextEditor=()=>null,ArticleMediaPanel=()=>null,ContentEditorHeader=()=>null;`,
};
const serve = await renderWorkspace(fixtures, [
  {
    find: /^@\/serverFunctions\/.+$/,
    replacement: "/data.js",
  },
  {
    find: /^@\/client\/features\/(sam\/useSamAccess|projects\/useProjectMarket)$/,
    replacement: "/data.js",
  },
  {
    find: /^(?:\.\/|@\/client\/features\/content\/)(ArticleResearchSummary|ArticleClusterSummary|WritingPagePicker|ArticleTextEditor|ArticleMediaPanel|ContentEditorHeader)$/,
    replacement: "/presentation.js",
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
      viewport: { width, height: 844 },
    });

    page.setDefaultNavigationTimeout(90000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    const home = await serve(page);
    /** @param {string} name */
    const button = (name) => page.getByRole("button", { name, exact: true });
    page.setDefaultTimeout(7500);
    await page.goto(home);
    await button("بررسی موضوع").click();
    await page.getByText(/سرچ کنسول متصل نیست/).waitFor();
    assert.equal(await button("۳ · تحقیق و ساخت طرح").count(), 0);
    await page
      .getByLabel("مقالهٔ جدید چه پرسش متفاوتی را پاسخ می‌دهد؟")
      .fill("این راهنما به نیاز آبیاری در زمستان می‌پردازد.");
    const approve = button("صفحات را بررسی کردم؛ هدف مقاله متفاوت است");
    await inspect(page, "review");
    await approve.tap();
    await button("۳ · تحقیق و ساخت طرح").click();
    await page.getByRole("link", { name: "نتیجه تازه" }).waitFor();
    assert.equal(
      await page.evaluate(() => document.body.dataset.promptText),
      undefined,
    );
    await approve.click();
    await button("۳ · تحقیق و ساخت طرح").click();
    await button("۵ · تأیید طرح و نگارش").click();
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

    await page.goto(home + "?page=" + encodeURIComponent(guide));
    await button("بررسی موضوع").click();
    await button("انتخاب به‌عنوان منبع ادغام").click();
    await button("۳ · تحقیق و ساخت طرح").click();
    await button("۵ · تأیید طرح و نگارش").click();
    await page.getByRole("heading", { name: "چک‌لیست انتشار ادغام" }).waitFor();
    const result = await page.evaluate(() => ({
      prompt: document.body.dataset.promptText,
      merge: {
        primary: document.body.dataset.primary,
        source: document.body.dataset.source,
      },
    }));
    assert.equal(result.merge.source, service);
    assert.equal(result.merge.primary, guide);
    assert.ok(
      result.prompt?.includes("PRIMARY EVIDENCE") &&
        result.prompt.includes("SECONDARY EVIDENCE"),
    );
    await page.locator("#article-preview").scrollIntoViewIfNeeded();
    await inspect(page, "merged");
    const body = page.frameLocator("#article-preview iframe").locator("body");
    await body.waitFor();
    assert.ok(
      await body.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    const text = await body.innerText();
    if (replay) assert.ok(text.length > 1000);
    await page.reload();
    await page.getByRole("heading", { name: "چک‌لیست انتشار ادغام" }).waitFor();
    assert.equal(await body.innerText(), text);
    assert.deepEqual(errors, []);
    await page.close();
    console.log(width);
  }
  console.log(
    "Passed distinct intent, newly discovered rival, cached search and persisted merge handoff.",
  );
} finally {
  await browser?.close();
}
