import { eq, count } from "drizzle-orm";
import { db } from "@/db";
import {
  projectCompetitors,
  projectKeyPages,
  savedKeywords,
} from "@/db/schema";
import { growth } from "./finalGrowth";
import { search, analytics } from "./finalGoogle";
import { DashboardService } from "../dashboard/services/DashboardService";
import { getAutomaticSkillRuns } from "../sam/automaticSkills";
import { listDecisions } from "../sam/decisionStore";
import {
  readContentClusters,
  readDiscoveredPages,
} from "../content/contentClusters";
import { isEditorialPage, sameSitePage } from "@/shared/contentClusters";
import { automaticSkills } from "@/shared/automaticSkills";
import { evaluateRun } from "@/shared/automationHealth";
import { auditIssueCopy } from "@/shared/auditIssueCopy";
import { type Context, resolve } from "../visibility/scope";
import { history, report } from "../visibility/audits";
import { type Feature } from "@/shared/accountAccess";
import { type Section, section, missing, num } from "./finalDocument";
import { projectSummary } from "../speed/summary";
import { scopeFor, speedDecisions } from "../speed/storage";
import type { SlowSummary } from "@/shared/speed/summary";
export type FinalContext = Context & { project: { domain: string | null } };
const dot = " · ";
type Allows = (...scopes: Feature[]) => boolean;
async function dashboard(c: FinalContext, allow: Allows) {
  const result: Section[] = [];
  const {
    rank: r,
    audit: a,
    backlinks: b,
  } = await DashboardService.getOverview({
    projectId: c.projectId,
    domain: c.project.domain,
  });
  if (allow("audit")) {
    const title = "سئوی فنی و خزش";
    const errors = a?.topIssues.map(
      (i) => auditIssueCopy(i.issueType)[0] + " در " + num(i.count) + " صفحه",
    );
    const first = a?.topIssues[0];
    result.push(
      !a
        ? missing(title, "یک خزش از آدرس اصلی سایت انجام دهید.")
        : section(
            title,
            [
              {
                completed: "تکمیل شد",
                running: "در حال اجرا",
                failed: "ناموفق",
              }[a.status],
              num(a.pagesCrawled) + " صفحهٔ خزش‌شده",
              num(a.totalIssueTypes) + " نوع ایراد",
              ...(errors ?? []),
            ].join(dot),
            a.status !== "completed"
              ? "ابتدا وضعیت خزش ناقص را بررسی کنید."
              : first
                ? auditIssueCopy(first.issueType)[1]
                : "پوشش خزش را با نقشهٔ سایت تطبیق دهید.",
            a.startedAt,
            first?.severity === "critical"
              ? "critical"
              : a.status !== "completed" || first
                ? "review"
                : "available",
          ),
    );
  }
  if (allow("rank-tracking")) {
    const title = "رتبهٔ کلمات کلیدی";
    result.push(
      !r?.lastCheckedAt
        ? missing(title, "کلمات مهم و دستگاه هدف را به ردیابی رتبه اضافه کنید.")
        : section(
            title,
            num(r.trackedKeywords) +
              " مورد در ردیابی" +
              dot +
              num(r.top10) +
              " مورد در ۱۰ رتبهٔ اول" +
              dot +
              num(r.improved) +
              " رشد" +
              dot +
              num(r.declined) +
              " افت",
            r.declined
              ? "صفحات دارای افت را با نتایج بالاتر در همان دستگاه مقایسه کنید."
              : "روند عبارت‌های پرنمایش را در دستگاه و منطقهٔ هدف دنبال کنید.",
            r.lastCheckedAt,
            r.declined ? "review" : "available",
          ),
    );
  }
  if (allow("backlinks")) {
    const title = "اعتبار دامنه و بک‌لینک‌ها";
    result.push(
      !b
        ? missing(title, "گزارش بک‌لینک دامنهٔ فعلی را بررسی کنید.")
        : section(
            title,
            num(b.backlinks) +
              " لینک ورودی" +
              dot +
              num(b.referringDomains) +
              " دامنهٔ ارجاع‌دهنده" +
              dot +
              num(b.newBacklinks) +
              " لینک تازه" +
              dot +
              num(b.lostBacklinks) +
              " لینک ازدست‌رفته",
            b.lostBacklinks
              ? "لینک‌های از دست رفته و وضعیت صفحهٔ مقصد را بررسی کنید."
              : "کیفیت دامنه‌های ارجاع‌دهنده و ارتباط موضوعی آن‌ها را ارزیابی کنید.",
            b.capturedAt,
            b.lostBacklinks ? "review" : "available",
          ),
    );
  }
  return result;
}
async function visibility(c: FinalContext) {
  const title = "معرفی سایت به هوش مصنوعی";
  const scope = await resolve(c).catch(() => null);
  if (!scope)
    return missing(title, "تأیید دامنه و دسترسی به این بخش را بررسی کنید.");
  const [latest] = await history(scope);
  if (!latest)
    return missing(title, "نمایهٔ برند را تأیید و نتیجهٔ خزش را ارزیابی کنید.");
  const v = await report(scope, latest.id);
  const problems = v.runs.filter((x) => x.critical).length;
  return section(
    title,
    num(v.urls.length) +
      " صفحه در نمونه" +
      dot +
      num(v.runs.length) +
      " عامل بررسی‌شده" +
      dot +
      num(problems) +
      " عامل با ایراد جدی" +
      dot +
      num(v.conflicts.length) +
      " تعارض در نشانه‌ها",
    "دسترسی خزنده‌ها و سازگاری نشانه‌های برند را بررسی کنید. این بررسی میزان حضور در پاسخ هوش مصنوعی را نمی‌سنجد.",
    v.at,
    problems || v.conflicts.length ? "review" : "available",
  );
}
const advice: Record<string, string> = {
  "seo-project-setup":
    "اطلاعات کسب‌وکار و صفحات مهم را با محتوای سایت تطبیق دهید.",
  "keyword-research":
    "نیاز جست‌وجو را با محتوای موجود مقایسه کنید تا صفحهٔ تکراری ساخته نشود.",
  "seo-coach": "افت کلیک را کنار نمایش و رتبه بررسی کنید.",
  "seo-audit":
    "برای مشکلات مهم، یک صفحهٔ نمونه را پس از اصلاح دوباره بررسی کنید.",
  "keyword-clustering": "هم‌پوشانی مقصدها و لینک‌های داخلی را بررسی کنید.",
  "competitive-landscape":
    "دامنه‌های رقیب را از نظر بازار هدف و خدمات مشابه بررسی کنید.",
  "competitor-analysis": "پوشش پرسش‌های کاربران را با صفحات برتر مقایسه کنید.",
  "link-prospecting":
    "ارتباط موضوعی و کیفیت هر دامنه را پیش از همکاری بررسی کنید.",
  "local-seo":
    "نام، محدودهٔ خدمت و راه‌های تماس را با اطلاعات واقعی کسب‌وکار تطبیق دهید.",
};
async function automation(id: string, allow: Allows) {
  const runs = await getAutomaticSkillRuns(id);
  const goals: Record<string, Feature> = {
    "keyword-research": "keywords",
    "keyword-clustering": "clusters",
    "seo-audit": "audit",
    "seo-project-setup": "context",
    "seo-coach": "search-performance",
    "link-prospecting": "backlinks",
  };
  return automaticSkills
    .filter((s) => !goals[s.name] || allow(goals[s.name]))
    .map(({ name, title }) => {
      const run = runs.find((r) => r.name === name);
      if (!run)
        return missing(title, "بررسی این بخش را از خودکارسازی سئو اجرا کنید.");
      const health = evaluateRun(run);
      const text =
        run.status === "error"
          ? ""
          : run.report
              .replace(/https?:\/\/\S+/gi, "")
              .replace(/[#*_\x60>|]+/g, " ")
              .replace(/\s+/g, " ")
              .trim();
      const excerpt =
        text.length > 350
          ? text.slice(0, 345).replace(/\s+\S*$/, "") + "…"
          : text;
      return section(
        title,
        [health.label, excerpt].filter(Boolean).join(dot),
        advice[name],
        run.observedAt ?? run.updatedAt,
        health.usable ? "available" : "review",
      );
    });
}
async function actions(id: string, withSpeed: boolean) {
  const list = [
    ...(await listDecisions(id)),
    ...(withSpeed ? await speedDecisions(await scopeFor(id)) : []),
  ];
  const title = "اقدام‌های اصلاحی و نتیجه‌ها";
  if (!list.length)
    return missing(
      title,
      "از پیشنهادهای دارای شاهد، اقدام قابل سنجش ثبت کنید.",
    );
  const n = (...states: string[]) =>
    list.filter((x) => states.includes(x.state)).length;
  return section(
    title,
    "در اقدامات اخیر" +
      dot +
      num(n("pending", "approved", "assigned")) +
      " در صف" +
      dot +
      num(n("verifying")) +
      " در انتظار سنجش" +
      dot +
      num(n("verified")) +
      " تأییدشده" +
      dot +
      num(n("regression", "no_change")) +
      " افت یا بدون تغییر",
    "اقدام‌های باز را با شواهد قبل و بعد از اصلاح بازبینی کنید.",
    null,
    n("regression", "no_change", "verifying") ? "review" : "available",
  );
}
async function inventory(c: FinalContext, allow: Allows) {
  const id = c.projectId;
  const items: Section[] = [];
  if (allow("context")) {
    const [keys] = await db
      .select({ n: count() })
      .from(projectKeyPages)
      .where(eq(projectKeyPages.projectId, id));
    const [rivals] = await db
      .select({ n: count() })
      .from(projectCompetitors)
      .where(eq(projectCompetitors.projectId, id));
    items.push(
      section(
        "صفحات کلیدی و رقبا",
        num(keys.n) + " صفحهٔ کلیدی و " + num(rivals.n) + " رقیب ثبت شده است.",
        "صفحات درآمدزا و رقبای مستقیم را در شناخت‌نامه بازبینی کنید.",
        null,
        keys.n && rivals.n ? "available" : "review",
      ),
    );
  }
  if (allow("saved")) {
    const [row] = await db
      .select({ n: count() })
      .from(savedKeywords)
      .where(eq(savedKeywords.projectId, id));
    items.push(
      section(
        "کلمات ذخیره‌شده",
        num(row.n) + " عبارت در فهرست پروژه",
        "کلمات را بر اساس هدف جست‌وجو به صفحات مقصد وصل کنید.",
        null,
        row.n ? "available" : "missing",
      ),
    );
  }
  if (allow("clusters")) {
    const groups = await readContentClusters(id);
    items.push(
      section(
        "نقشهٔ محتوا و لینک‌سازی داخلی",
        num(groups.length) +
          " گروه موضوعی و " +
          num(groups.reduce((n, g) => n + g.pages.length, 0)) +
          " صفحهٔ زیرمجموعه",
        "پیوندهای بین صفحات زیرمجموعه و صفحهٔ اصلی هر گروه را بررسی کنید.",
        null,
        groups.length ? "available" : "missing",
      ),
    );
  }
  if (allow("content")) {
    const pages = (await readDiscoveredPages(id)).filter(
      (p) =>
        sameSitePage(p.url, c.project.domain ?? "") && isEditorialPage(p.url),
    );
    items.push(
      section(
        "مقالات و صفحات خدمات",
        num(pages.length) + " صفحهٔ محتوایی در فهرست شناسایی‌شدهٔ پروژه",
        "صفحات هم‌موضوع و محتوای قدیمی را پیش از تولید مقاله بررسی کنید.",
        null,
        pages.length ? "available" : "missing",
      ),
    );
  }
  return items;
}
export async function collectFinal(c: FinalContext, fresh = false) {
  const allow: Allows = (...keys) => !keys.some((k) => c.blocked?.includes(k));
  const id = c.projectId;
  const safe = async (title: string, read: () => Promise<Section[]>) =>
    read().catch(() => [
      section(
        title,
        "دادهٔ این بخش هنگام تهیهٔ گزارش در دسترس نبود.",
        "دسترسی و وضعیت منبع را بررسی کنید.",
        null,
        "error",
      ),
    ]);
  const withSpeed = allow("audit", "recommendations");
  let speed: SlowSummary | null = null;
  const parts = await Promise.all([
    withSpeed
      ? safe("سرعت سایت", async () => {
          const s = await projectSummary(id, true);
          speed = s;
          if (!s)
            return [
              missing(
                "سرعت سایت",
                "از بخش سرعت، صفحهٔ کلیدی را روی موبایل بررسی کنید.",
              ),
            ];
          return [
            section(
              "سرعت سایت و تجربهٔ کاربر",
              s.headline + dot + s.quality,
              s.open
                ? "صفحات با افت تأییدشده را به ترتیب اهمیت بررسی و پس از اصلاح روی همان دستگاه بازآزمایی کنید."
                : s.waiting
                  ? "نتیجهٔ تست تأییدی را پیش از تصمیم‌گیری بررسی کنید."
                  : s.weak
                    ? "شواهد تست‌های ضعیف را بررسی و پایش هفتگی را دنبال کنید."
                    : "پوشش پایش صفحات مهم و سابقهٔ هفتگی را بررسی کنید.",
              s.latest,
              !s.latest
                ? "missing"
                : s.open
                  ? "critical"
                  : s.weak || s.waiting
                    ? "review"
                    : "available",
            ),
          ];
        })
      : [],
    allow("search-performance")
      ? safe("سرچ کنسول", async () => [await search(id, fresh)])
      : [],
    allow("search-performance")
      ? safe("تحلیل رفتار بازدیدکننده", async () => [
          await analytics(id, fresh),
        ])
      : [],
    allow(
      "quick-wins",
      "search-performance",
      "rank-tracking",
      "audit",
      "recommendations",
    )
      ? safe("فرصت‌های رشد", async () => [await growth(id)])
      : [],
    safe("رتبه، خزش و لینک‌ها", () => dashboard(c, allow)),
    safe("محتوا و شناخت پروژه", () => inventory(c, allow)),
    allow("ai-visibility")
      ? safe("معرفی سایت به هوش مصنوعی", async () => [await visibility(c)])
      : [],
    allow("recommendations")
      ? safe("اصلاحات", async () => [await actions(id, withSpeed)])
      : [],
    allow("recommendations")
      ? safe("خودکارسازی سئو", () => automation(id, allow))
      : [],
  ]);
  return { parts: parts.flat(), speed: speed as SlowSummary | null };
}
