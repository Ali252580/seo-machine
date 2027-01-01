import { z } from "zod";
// Isolate route components from API calls and account data. Run with installed Chrome.
import { build } from "vite";
import tailwind from "@tailwindcss/vite";
import { chromium, webkit } from "@playwright/test";
import assert from "node:assert/strict";
import path from "node:path";
const sample = `
import React from "react"
import {createRoot} from "react-dom/client"
import "@/client/styles/app.css"
import {ContentWorkspace} from "@/client/features/content/ContentWorkspace"
import {ProjectContentEditor} from "@/client/features/content/ProjectContentEditor"
import {SavedKeywordsHeader} from "@/client/features/saved-keywords/SavedKeywordsHeader"
import {SamStartPanel} from "@/client/features/sam/SamStartPanel"
import {Layout} from "@/client/features/live-rank/Layout"
import {ReportTemplatesList} from "@/client/features/reports/ReportTemplatesList"
import {AuditHistorySection} from "@/client/features/audit/launch/AuditHistorySection"
import {PromptExplorerResults} from "@/client/features/ai-search/components/PromptExplorerResults"
import {AdminTable,AdminRow} from "@/client/features/billing/admin/AdminTable"
import {MemberRow} from "@/client/features/team/TeamTableRows"
import {AuthPageCard} from "@/client/features/auth/AuthPage"
import {Route as Agent} from "@/routes/_app/ai"
import {AdminDirectory} from "@/client/features/billing/admin/AdminDirectory"
import {AdminAccessMessage} from "@/client/features/billing/admin/AdminAccessMessage"
import {AdminWorkspace} from "@/client/features/billing/admin/AdminNavigation"
import {RankTrackingDetailHeader} from "@/client/features/rank-tracking/RankTrackingDetailHeader"
import {LegalPage} from "@/client/components/LegalPage"
import {Route as Support} from "@/routes/_app/support"
import {Route as Projects} from "@/routes/_app/projects"
import {Route as Setup} from "@/routes/_app/help/dataforseo-api-key"
import {Route as Help} from "@/routes/_app/help/openrouter-api-key"
import {Route as Settings} from "@/routes/_app/settings"
const long="example".repeat(12)+".com"
const when=new Date().toISOString()
import {ArticleCompetitionPanel} from "@/client/features/content/ArticleCompetitionPanel"
function Competition(){
 const [scope,setScope]=React.useState("");const [approved,approve]=React.useState(false)
 return <ArticleCompetitionPanel projectId="demo" keyword="بام سبز" domain="garden.example" coverage={{checked:true,gscStatus:"not_connected",metrics:[]}} pages={[{url:"https://garden.example/service",title:"سفارش بام سبز"},{url:"https://garden.example/guide",title:"راهنمای بام سبز"}]} drafts={[]} scope={scope} setScope={setScope} approved={approved} approve={()=>approve(true)} busy={false} merge="" setMerge={()=>{}}/>
}
const samples = Array.from({length:27},(_,i)=>({id:String(i),name:"پروژه "+i,domain:i+".example.com",organizationId:"org",archivedAt:i===26?when:null,searchConsoleSite:i===1?null:"sc-domain:"+long,analyticsPropertyId:i===0?null:"400"+i}))
const cases={
adminDenied:<AdminAccessMessage hosted reason="FORBIDDEN" retry={()=>{}}/>,
adminProjects:<AdminWorkspace active="admin-projects" title="پروژه‌ها" refreshing={false} onRefresh={()=>{}}><AdminDirectory section="admin-projects" search="" data={{}} rows={{visibleProjects:samples,visibleWorkspaces:[],workspaceById:new Map([["org",{id:"org",name:"سازمان",ownerEmail:"user@"+long}]])}}/></AdminWorkspace>,
competition:<Competition/>,

agent:<Agent.component/>,
adminNav:<AdminWorkspace active="admin-users" title="کاربران" refreshing={false} onRefresh={()=>{}}><div>کاربران</div></AdminWorkspace>,
rank:<RankTrackingDetailHeader config={{languageCode:"fa",domain:long,locationCode:2364,devices:["mobile","desktop"],serpDepth:10,scheduleInterval:"weekly"}} activeDevice="mobile" comparePeriod="7d" hasBothDevices/>,
legal:<LegalPage title="حریم خصوصی" description="توضیحات"><p>متن</p></LegalPage>,
content:<ContentWorkspace projectId="demo" search={{mode:"article"}}/>,
editor:<ProjectContentEditor projectId="demo" blog/>,
saved:<SavedKeywordsHeader totalCount={31}/>,
assistant:<SamStartPanel projectId="demo"/>,
tracking:<Layout/>,
templates:<ReportTemplatesList templates={[{name:long,description:"تحلیل ماهانه",updatedAt:when,id:"x"}]}/>,
audit:<AuditHistorySection history={[{id:"x",status:"completed",pagesCrawled:120,startUrl:"https://example.com",startedAt:when,ranLighthouse:true}]}/>,
answers:<PromptExplorerResults result={{results:[{model:"chat_gpt",status:"success",text:"پاسخ",brandMentioned:true,citations:[],fanOutQueries:[]},{model:"claude",status:"error",message:"خطا"}],highlightBrand:"نمونه"}}/>,
admin:<AdminTable title="اعضا" columns={["کاربر","اعتبار"]}><tbody><AdminRow><td>{long}</td><td>۱۲۰</td></AdminRow></tbody></AdminTable>,
team:<table className="table table-sm max-md:block max-md:[&_tbody]:block"><tbody><MemberRow member={{role:"member",user:{email:long}}}/></tbody></table>,
login:<AuthPageCard title="ورود به حساب کاربری"><button>ورود</button></AuthPageCard>,
support:<Support.component/>,projects:<Projects.component/>,setup:<Setup.component/>,help:<Help.component/>,settings:<Settings.component/>
}
const root=createRoot(document.getElementById("root"))
window.addEventListener("preview",({detail:name})=>root.render(<div key={name} data-view={name}>{cases[name]}</div>))
window.names=Object.keys(cases)
`;
const fixture = `
import React from "react"
export const Link=({children,to,className,hash,...props})=><a href={hash?"#"+hash:to} aria-label={props["aria-label"]} className={className}>{children}</a>
export const createFileRoute=()=>options=>options,useNavigate=()=>()=>{},useLocation=()=>""
export const useProjectMarket=()=>({domain:"example.com"}),useBrandBrain=()=>({}),useProjectEditor=p=>({...p,wordpress:{},title:"عنوان آزمایشی".repeat(8),content:"متن"})
export const useSession=()=>({}),useQuery=({queryKey})=>({data:queryKey?.[0]==="projects"&&queryKey.length===1?[{id:"1",name:"نمونه",domain:"example.com"},{id:"2",name:"دوم",domain:"test.ir"}]:undefined})
export const organizationContextQueryOptions=()=>({}),getLastProjectId=()=>"1",isHostedClientAuthMode=()=>true
export const workspaceDrafts=()=>[],hasOrgPermission=()=>false
export const ExternalUrlCell=({value})=><bdi>{value}</bdi>,StatusBadge=()=> "تکمیل شد",formatDate=()=>"۱۴۰۵/۱/۱",MarkdownAnswer=({text})=>text
export const Placeholder=()=>null,WalletAlert=Placeholder,BrandBrain=Placeholder,WritingPagePicker=Placeholder,KeywordGap=Placeholder,KeywordOpportunities=Placeholder,AutoTopic=Placeholder,PreviousDrafts=Placeholder,QueueDraftReview=Placeholder,EditorTopicFields=Placeholder,EditorDraftControls=Placeholder,EditorPublishing=Placeholder,SharedProject=Placeholder,CreateProjectModal=Placeholder,Outlet=Placeholder,useQueryClient=()=>({}),useMutation=()=>({})
`;
const mocks =
  /^(?:@tanstack\/(?:react-router|react-query)|@\/serverFunctions\/.*|@\/lib\/(?:auth-client|auth-mode|auth-redirect|org-permissions)|@\/client\/(?:features\/(?:projects\/(?:useProjectMarket|SharedProject|CreateProjectModal)|team\/organizationQueries|audit\/shared)|lib\/active-project|components\/table\/url)|\.\/(?:WalletAlert|BrandBrain|WritingPagePicker|KeywordGap|KeywordOpportunities|AutoTopic|contentWorkspaceData|PreviousDrafts|QueueDraftReview|EditorTopicFields|EditorDraftControls|EditorPublishing|useProjectEditor|MarkdownAnswer))$/;
const out = await build({
  configFile: false,
  publicDir: false,
  logLevel: "error",
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    write: false,
    lib: { entry: "view.tsx", formats: ["iife"], name: "views" },
  },
  esbuild: { jsx: "automatic" },
  plugins: [
    tailwind(),
    {
      name: "offline",
      enforce: "pre",
      resolveId(id) {
        if (id.replaceAll("\\", "/").endsWith("/view.tsx") || id === "view.tsx")
          return path.resolve(id);
        if (mocks.test(id)) return path.resolve("fixture.tsx");
      },
      load(id) {
        if (id === path.resolve("view.tsx")) return sample;
        if (id === path.resolve("fixture.tsx"))
          return { code: fixture, syntheticNamedExports: "Placeholder" };
      },
    },
  ],
  resolve: {
    alias: [
      {
        find: /^@\/(?!serverFunctions|lib\/|client\/(?:lib\/active-project|components\/table\/url|features\/(?:projects\/(?:useProjectMarket|SharedProject|CreateProjectModal)|team\/organizationQueries|audit\/shared)))/,
        replacement: path.resolve("src").replaceAll("\\", "/") + "/",
      },
    ],
  },
});
const chunk = z.object({
  output: z.array(
    z.object({
      type: z.string(),
      fileName: z.string(),
      source: z.string().optional(),
      code: z.string().optional(),
    }),
  ),
});
const files = z.union([chunk, z.array(chunk)]).parse(out);
const output = (Array.isArray(files) ? files[0] : files).output;
const css = output.find((f) => f.fileName.endsWith(".css"))?.source;
const js = output.find((f) => f.type === "chunk")?.code;
assert.ok(css && js);
const browser =
  process.env.UI_WEBKIT === "1"
    ? await webkit.launch({ headless: true })
    : await chromium.launch({
        ...(process.env.CI ? {} : { channel: "chrome" }),
        headless: true,
      });
try {
  const page = await browser.newPage({ isMobile: true, hasTouch: true });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.route("**/*", (route) => route.abort());
  await page.setContent(
    '<html lang="fa" dir="rtl"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div></html>',
  );
  await page.addStyleTag({
    content: css,
  });
  await page.addScriptTag({
    content: js,
  });
  page.setDefaultTimeout(2500);
  for (const width of [320, 360, 390, 430, 768, 1280, 1366]) {
    await page.setViewportSize({ width, height: 844 });
    for (const name of z
      .array(z.string())
      .parse(await page.evaluate("window.names"))) {
      await page.evaluate((n) => {
        window.dispatchEvent(new CustomEvent("preview", { detail: n }));
      }, name);
      await page
        .locator('[data-view="' + name + '"]')
        .waitFor({ state: "attached" });
      assert.equal(errors.length, 0, name + errors.join(","));
      const spills = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            "body,main,section,header,nav,button,div",
          ),
        ]
          .filter(
            (el) =>
              el.clientWidth &&
              el.scrollWidth > el.clientWidth + 2 &&
              ["visible", "hidden"].includes(getComputedStyle(el).overflowX) &&
              !el.classList.contains("truncate"),
          )
          .map(
            (el) => el.className + " " + el.scrollWidth + "/" + el.clientWidth,
          ),
      );
      if (spills.length) console.log(width, name, spills);
      if (process.env.UI_CAPTURE && width === 320)
        await page.screenshot({ path: ".vercel/mobile-" + name + ".png" });
      if (name === "competition") {
        const confirm = page.getByRole("button", { name: /صفحات را بررسی/ });
        assert.ok(
          await confirm.evaluate(
            (el) => el.scrollHeight <= el.clientHeight + 1,
          ),
        );
        assert.ok(await confirm.isDisabled());
        await page
          .getByRole("textbox")
          .fill("این راهنما به نیاز آبیاری در زمستان می‌پردازد.");
        await confirm.tap();
        await page.getByText("محدودهٔ نگارش تأیید شد").waitFor();
      }
      if (name === "projects") {
        await page.getByRole("searchbox").fill("test.ir");
        await page.getByText("دوم", { exact: true }).waitFor();
        assert.equal(await page.getByText("نمونه", { exact: true }).count(), 0);
      }
      if (name === "adminProjects") {
        const projectRows = page
          .getByRole("table", { name: "پروژه‌ها و اتصال‌ها" })
          .locator("tbody tr");
        assert.equal(await projectRows.count(), 25);
        await page.getByRole("button", { name: "بعدی", exact: true }).tap();
        assert.equal(await projectRows.count(), 2);
        const status = page.getByLabel("وضعیت پروژه", { exact: true });
        const link = page.getByLabel("وضعیت اتصال گوگل");
        await status.selectOption("active");
        await link.selectOption("no-ga");
        assert.equal(await projectRows.count(), 1);
        assert.match(await projectRows.innerText(), /0\.example/);
        await link.selectOption("no-gsc");
        assert.match(await projectRows.innerText(), /1\.example/);
        await status.selectOption("archived");
        await link.selectOption("both");
        assert.match(await projectRows.innerText(), /26\.example/);
        assert.equal(
          await projectRows.getByRole("link").getAttribute("href"),
          "/admin/organizations/org?tab=projects",
        );
      }
      if (name === "adminNav" && width < 768) {
        await page.getByRole("button", { name: "بخش‌های مدیریت" }).tap();
        await page.getByText("تاریخچهٔ مدیریت", { exact: true }).waitFor();
        assert.equal(await page.locator("#admin-sections a").count(), 13);
      }
      if (name === "tracking") {
        await page.getByRole("button").tap();
        await page.getByText("خروج از تمام‌صفحه").waitFor();
      }
      if (name === "answers") await page.getByText(/۱ پاسخ از ۲ مدل/).waitFor();
      if (spills.length) errors.push(name);
    }
    console.log("Passed", width);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
