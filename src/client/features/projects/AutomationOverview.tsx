import { confirmUnbilled } from "@/serverFunctions/automation";
import { useMutation } from "@tanstack/react-query";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { getDashboardRecommendations } from "@/serverFunctions/dashboard";
import {
  getProjectAutomation,
  getRunHistory,
} from "@/serverFunctions/automation";
import { useSources } from "./AutomationCalendar";
import { ReportTools } from "./ReportTools";
import { groupFor } from "./reportDownload";
import { tasks } from "./automationGuide";
import { ActionHistory } from "./ActionHistory";
import { evaluateRun } from "@/shared/automationHealth";
import { ExternalUrlCell } from "@/client/components/table/url";
import { ChevronLeft } from "lucide-react";
const fa = (n: number) => n.toLocaleString("fa");
const date = (s: string) =>
  new Date(s).toLocaleDateString("fa-IR", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const stage = {
  queued: "در صف",
  collect: "دریافت داده",
  persist: "ذخیره",
  settle: "تسویه",
  complete: "تمام شد",
  skipped: "اجرا نشد",
  uncertain: "نیازمند بررسی رسید",
  failed: "ناموفق",
  cancelled: "لغو شد",
};
function Recent({ projectId, owner }: { projectId: string; owner: boolean }) {
  const history = useQuery({
    queryKey: ["automationHistory", projectId],
    queryFn: () => getRunHistory({ data: { projectId } }),
    refetchInterval: 60000,
  });
  const resolve = useMutation({
    mutationFn: ({ id, proof }: { id: string; proof: string }) =>
      confirmUnbilled({ data: { projectId, id, proof, confirmed: true } }),
    onSuccess: () => history.refetch(),
  });
  return (
    <details className="min-w-0 border-t border-base-300 pt-3">
      <summary className="cursor-pointer font-medium">
        اجراهای اخیر
        {history.data?.length ? " · " + fa(history.data.length) : ""}
      </summary>
      {history.isError ? (
        <p role="alert">دریافت سابقه ممکن نشد.</p>
      ) : history.isPending ? (
        <p>در حال دریافت…</p>
      ) : !history.data.length ? (
        <p>
          از زمان فعال شدن ثبت نسخه‌ها، اجرای تازه‌ای ثبت نشده است. گزارش‌های
          قبلی در فهرست مهارت‌ها هستند.
        </p>
      ) : (
        history.data.map((j) => (
          <details
            className="mt-2 rounded-lg bg-base-200/60 p-3 [overflow-wrap:anywhere]"
            key={j.id}
          >
            <summary className="cursor-pointer">
              {j.name === "weekly" ? "پیشنهادهای دوره‌ای" : tasks[j.name][0]} ·{" "}
              {j.run ? evaluateRun(j.run).label : stage[j.stage]} ·{" "}
              {date(j.started)}
            </summary>
            <p>
              {stage[j.stage]} · {j.manual ? "دستی" : "خودکار"} ·{" "}
              {fa(
                Math.max(
                  0,
                  Math.round(
                    (Date.parse(j.heartbeat) - Date.parse(j.started)) / 1000,
                  ),
                ),
              )}{" "}
              ثانیه · مصرف ثبت‌شده {fa(j.charged)} اعتبار
            </p>
            <p className="text-xs">
              شناسهٔ اجرا · <bdi>{j.id}</bdi> · نسخهٔ تنظیمات {fa(j.revision)}
            </p>
            {j.note && <p>{j.note}</p>}
            {j.stage === "uncertain" && owner && (
              <>
                <p>
                  ابتدا هزینهٔ رسید سرویس را با مصرف ثبت‌شده تطبیق دهید. در صورت
                  اختلاف، رزرو باید باقی بماند.
                </p>
                <button
                  className="btn btn-sm btn-outline min-h-11"
                  disabled={resolve.isPending}
                  onClick={() => {
                    const proof = window.prompt(
                      "فقط اگر سرویس تأیید کرده که هزینهٔ ثبت‌نشده‌ای وجود ندارد، شناسهٔ پیگیری را برای آزادسازی مانده وارد کنید.",
                    );
                    if (
                      proof &&
                      proof.trim().length >= 5 &&
                      window.confirm(
                        "تأیید می‌کنم هزینهٔ ثبت‌نشده نداریم و ماندهٔ رزرو آزاد شود.",
                      )
                    )
                      resolve.mutate({ id: j.id, proof });
                  }}
                >
                  تطبیق رسید و آزادسازی مانده
                </button>
                {resolve.isError && <p role="alert">تطبیق انجام نشد.</p>}
              </>
            )}
            {j.run && (
              <>
                <div className="my-2 whitespace-pre-line">{j.run.report}</div>
                <ReportTools run={j.run} />
              </>
            )}
          </details>
        ))
      )}
    </details>
  );
}
export function AutomationOverview({ projectId }: { projectId: string }) {
  const settings = useQuery({
    queryKey: ["projectAutomation", projectId],
    queryFn: () => getProjectAutomation({ data: { projectId } }),
  });
  const query = useQuery({
    queryKey: ["dashboardRecommendations", projectId],
    queryFn: () => getDashboardRecommendations({ data: { projectId } }),
  });
  const info = useSources(projectId);
  const data = query.data,
    s = info.data,
    p = settings.data?.policy;
  const top =
    data?.status === "ready"
      ? data.items
          .filter(
            (i) =>
              i.page && i.snapshot && groupFor(i, data.updatedAt) === "review",
          )
          .slice(0, 3)
      : [];
  return (
    <>
      <section className="mb-4 grid min-w-0 gap-4 rounded-2xl border border-base-300 bg-base-100 p-4 text-sm leading-7 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold">اقدام‌های امروز</h2>
            <Link
              to="/p/$projectId/recommendations"
              params={{ projectId }}
              hash="seo-proposals"
              className="btn btn-sm btn-ghost text-primary min-h-11"
            >
              همهٔ پیشنهادها
              <ChevronLeft size={16} />
            </Link>
          </div>
          {query.isPending ? (
            <p role="status">در حال خواندن پیشنهادها…</p>
          ) : query.isError ? (
            <p role="alert">پیشنهادها در دسترس نیستند.</p>
          ) : !top.length ? (
            <p>
              {!data?.updatedAt
                ? "هنوز گزارشی برای پیشنهادها ثبت نشده است."
                : data.status === "running"
                  ? "بررسی در جریان است."
                  : data.status === "no_data"
                    ? "داده برای پیشنهاد کافی نیست."
                    : "اقدام تازه‌ای با شواهد معتبر در انتظار بررسی نیست."}
            </p>
          ) : (
            top.map((i) => (
              <details
                key={i.id}
                className="border-t border-base-300 py-2 [overflow-wrap:anywhere]"
              >
                <summary className="cursor-pointer font-medium">
                  {i.title}
                </summary>
                <p>{i.action}</p>
                <p>{i.evidence}</p>
                <p className="text-xs leading-6 text-base-content/75">
                  {i.auditId
                    ? "اثر فنی · شاهد ممیزی"
                    : "اثر محتوایی · نیازمند بررسی"}{" "}
                  · مشاهده بدون هزینه
                </p>
                {i.page && <ExternalUrlCell value={i.page} />}
                <Link
                  className="btn btn-sm btn-outline min-h-11 mt-2"
                  to="/p/$projectId/recommendations"
                  params={{ projectId }}
                  hash="seo-proposals"
                >
                  بررسی و تصمیم
                </Link>
              </details>
            ))
          )}
        </div>
        <div className="min-w-0 space-y-3 md:border-s md:border-base-300 md:ps-4">
          <details>
            <summary className="cursor-pointer font-medium">
              وضعیت داده و بودجه
            </summary>
            {info.isError && <p>اطلاعات منابع در دسترس نیست.</p>}
            {s && (
              <>
                <p>
                  سرچ کنسول ·{" "}
                  {s.monitor?.snapshot?.end
                    ? "تا " +
                      s.monitor.snapshot.end +
                      (s.monitor.status === "ok" ? "" : " · آخرین پایش ناقص")
                    : s.monitor
                      ? "منتظر دادهٔ نهایی"
                      : "متصل نیست"}
                </p>
                {s.latest ? (
                  <>
                    <p>
                      آخرین ممیزی · {date(s.latest.at)} · {fa(s.latest.read)}{" "}
                      صفحه بررسی شد ·{" "}
                      {s.latest.discovered === null
                        ? "تعداد کشف‌شده نامشخص"
                        : fa(s.latest.discovered) + " نشانی کشف‌شده"}{" "}
                      ·{" "}
                      {s.latest.pending === null
                        ? "صف نامشخص"
                        : fa(s.latest.pending) + " بررسی‌نشده"}
                      {s.latest.skipped !== null &&
                        " · " + fa(s.latest.skipped) + " مستثنا"}
                      {s.latest.limit ? " · سقف " + fa(s.latest.limit) : ""}
                    </p>
                    <p>
                      {fa(s.issueCount)} مورد در {fa(s.affected)} صفحه ·{" "}
                      {fa(s.latest.psi)} بررسی عملکرد
                    </p>
                    {s.comparison && (
                      <p>
                        در مقایسه با {date(s.comparison.before)} ·{" "}
                        {fa(s.comparison.matchedPages)} صفحه مشترک،{" "}
                        {fa(s.comparison.counts.persistent)} ایراد تکراری،{" "}
                        {fa(s.comparison.counts.unknown)} نیازمند بازآزمایی،{" "}
                        {fa(s.comparison.counts.absent)} دیگر دیده نشد.
                        {s.comparison.baselineStats &&
                          s.comparison.baselineStats.raw >
                            s.comparison.baselineStats.unique && (
                            <span className="block text-xs leading-6">
                              از {fa(s.comparison.baselineStats.raw)} ثبت قبلی،{" "}
                              {fa(s.comparison.baselineStats.unique)} ایراد
                              مستقل قابل مقایسه است. موارد تکراری یا فاقد شواهد
                              معتبر، رفع‌شده محسوب نمی‌شوند.
                            </span>
                          )}
                      </p>
                    )}
                    <Link
                      className="btn btn-sm btn-outline min-h-11"
                      to="/p/$projectId/audit"
                      params={{ projectId }}
                      search={{ tab: "issues", auditId: s.latest.id }}
                    >
                      مشاهده و بازآزمایی
                    </Link>{" "}
                    {s.largest && s.latest.id !== s.largest.id && (
                      <Link
                        className="btn btn-sm btn-soft min-h-11 h-auto py-2 whitespace-normal"
                        to="/p/$projectId/audit"
                        params={{ projectId }}
                        search={{ tab: "issues", auditId: s.largest.id }}
                      >
                        گسترده‌ترین ممیزی · {fa(s.largest.read)} صفحه ·{" "}
                        {date(s.largest.at)}
                      </Link>
                    )}
                  </>
                ) : (
                  <p>ممیزی کامل ثبت نشده است.</p>
                )}
                <p>
                  فهرست خزش و کشف پروژه · {fa(s.inventory)} · صفحات کلیدی{" "}
                  {fa(s.curated)}
                </p>
                <p>
                  نقشهٔ سایت {fa(s.sitemap)} · وردپرس {fa(s.wordpress)} · سرچ
                  کنسول {s.search ? fa(s.search) : "بدون سابقهٔ ثبت‌شده"} ·
                  منابع ذخیره‌شده هم‌پوشانی دارند و نمونه ممکن است ناقص باشد.
                </p>
              </>
            )}
            <Link
              className="btn btn-sm btn-outline min-h-11"
              to="/p/$projectId/recommendations"
              params={{ projectId }}
              hash="seo-schedule"
            >
              تقویم و سقف مصرف
            </Link>
          </details>
          <p className="text-xs leading-6">
            {s?.latest
              ? "آخرین خزش · " + date(s.latest.at)
              : "تاریخ خزش نامشخص"}{" "}
            ·{" "}
            {p?.mode === "enforce"
              ? "سقف هر اجرا " + fa(p.perRun) + " اعتبار"
              : p
                ? "بدون سقف مستقل پروژه"
                : "بودجه نامشخص"}
            {settings.data?.creditBalance != null
              ? " · موجودی " + fa(settings.data.creditBalance)
              : ""}
          </p>
          <Recent projectId={projectId} owner={!!settings.data?.canBudget} />
        </div>
      </section>
      <ActionHistory
        projectId={projectId}
        manage={!!settings.data?.canManage}
      />
    </>
  );
}
