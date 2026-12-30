import {
  BadgeCheck,
  CircleHelp,
  ScanSearch,
  ScanFace,
  Globe2,
  Contact,
  Building2,
  ExternalLink,
} from "lucide-react";
import type { Report } from "@/server/features/visibility/audits";
import { agents } from "@/shared/visibility/catalog";
import { formatPersianDate } from "@/shared/format";

function signal(report: Pick<Report, "runs">, rule: number) {
  // Identity checks are shared across crawlers. Count each page once.
  const rows =
    report.runs[0]?.rows.filter((r) => r.rule === rule && r.state !== "na") ??
    [];
  const found = rows.find((r) => r.state === "pass");
  const unknown = !rows.length || rows.some((r) => r.state === "unknown");
  return {
    state: found ? "pass" : unknown ? "unknown" : "fail",

    page: found?.url,
    rows,
  } as const;
}
export function pageLabel(url: string) {
  try {
    const path = decodeURIComponent(new URL(url).pathname)
      .split("/")
      .filter(Boolean)
      .at(-1);
    return path?.replace(/[-_]/g, " ") || "صفحهٔ اصلی";
  } catch {
    return "مشاهدهٔ صفحه";
  }
}
export function PageLink({ url }: { url: string }) {
  if (!/^https?:\/\//i.test(url)) return <span>نشانی نامعتبر</span>;
  return (
    <a
      className="inline-flex max-w-full items-center gap-1 align-middle text-primary hover:underline"
      target="_blank"
      rel="noreferrer"
      title={url}
      href={url}
    >
      <bdi className="truncate max-w-56">{pageLabel(url)}</bdi>
      <ExternalLink size={14} aria-hidden="true" className="shrink-0" />
    </a>
  );
}
export function Recognition({
  report,
  name,
}: {
  report: Report;
  name?: string;
}) {
  const brand = signal(report, 6);
  const confirmed = brand.state === "pass";
  const Icon = confirmed
    ? BadgeCheck
    : brand.state === "fail"
      ? ScanSearch
      : CircleHelp;
  const counts = agents.map((agent) => report.access[agent]);
  const full = counts.filter(
    (a) =>
      a &&
      a.allowed > 0 &&
      a.allowed === report.urls.length &&
      !a.blocked &&
      !a.unknown,
  ).length;
  const blocked = counts.filter((a) => a?.blocked > 0).length;
  return (
    <section
      aria-label="نتیجهٔ شناسایی"
      className="rounded-2xl border border-base-300 overflow-hidden bg-base-100"
    >
      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_auto] gap-5 items-center bg-base-200/60 p-4 sm:p-6">
        <div className="flex gap-3 items-start min-w-0">
          <span
            className={
              "grid place-items-center rounded-xl size-10 sm:size-12 shrink-0 " +
              (confirmed
                ? "bg-emerald-100 text-emerald-800"
                : brand.state === "fail"
                  ? "bg-amber-100 text-amber-900"
                  : "bg-base-300")
            }
          >
            <Icon size={28} aria-hidden="true" />
          </span>
          <div className="space-y-1 min-w-0">
            <p className="text-xs text-base-content/70">
              هویت برند در سایت · {formatPersianDate(report.at)}
            </p>
            <h2 className="font-bold text-lg sm:text-2xl leading-relaxed break-words">
              {confirmed ? (
                <>نام برند {name && <bdi>«{name}»</bdi>} در سایت پیدا شد</>
              ) : brand.state === "fail" ? (
                "نام برند در متن صفحات پیدا نشد"
              ) : (
                "برای تشخیص برند شواهد کافی نداریم"
              )}
            </h2>
            <p className="text-sm leading-7">
              {confirmed
                ? brand.page && (
                    <>
                      منبع · <PageLink url={brand.page} /> ·{" "}
                    </>
                  )
                : brand.state === "fail"
                  ? "نام تأییدشده را در متن صفحهٔ اصلی یا دربارهٔ ما بنویسید."
                  : "صفحهٔ اصلی و دربارهٔ ما را دوباره خزش کنید."}{" "}
              حضور در پاسخ‌های هوش مصنوعی بررسی نشده است.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex gap-1 items-end h-10" aria-hidden="true">
            {counts.map((a, i) => (
              <span
                key={agents[i]}
                className={
                  "rounded-sm w-2 " +
                  (a?.blocked
                    ? "bg-amber-500 h-1/2"
                    : !a?.allowed || a.unknown
                      ? "bg-base-content/25 h-1/4"
                      : "bg-emerald-600 h-full")
                }
              />
            ))}
          </div>
          <div>
            <p className="font-bold text-lg">
              {full.toLocaleString("fa")} از{" "}
              {agents.length.toLocaleString("fa")} خزنده
            </p>
            <p className="text-xs">مجوز همهٔ صفحات نمونه را دارند</p>
          </div>
        </div>
      </div>
      <div className="grid gap-3 p-4 sm:px-6 sm:grid-cols-3 text-sm">
        {[
          { rule: 6, label: "نام برند", Icon: ScanFace },
          { rule: 7, label: "راه تماس عمومی", Icon: Contact },
          { rule: 8, label: "اطلاعات ساختاریافتهٔ برند", Icon: Building2 },
        ].map(({ rule, label, Icon: Symbol }) => {
          const result = signal(report, rule);
          return (
            <details key={rule} className="min-w-0">
              <summary className="flex gap-2 min-h-11 items-center justify-between cursor-pointer border-b border-base-300 sm:flex-wrap">
                <span className="flex items-center gap-2">
                  <Symbol size={17} aria-hidden="true" />
                  {label}
                </span>
                <span className="text-xs font-medium">
                  {result.state === "pass"
                    ? "✓ پیدا شد"
                    : result.state === "unknown"
                      ? "نامشخص"
                      : "نیاز به اصلاح"}{" "}
                  ‹
                </span>
              </summary>
              <div className="pt-2 space-y-2">
                {result.rows.length
                  ? result.rows.map((r) => (
                      <div key={r.url}>
                        <PageLink url={r.url} /> ·{" "}
                        {r.state === "pass"
                          ? "پیدا شد"
                          : r.state === "fail"
                            ? "ناقص"
                            : "نامشخص"}
                      </div>
                    ))
                  : "صفحه‌ای برای این بررسی وجود ندارد."}
              </div>
            </details>
          );
        })}
      </div>
      <div className="flex items-start gap-2 px-4 sm:px-6 pb-4 text-xs leading-6 text-base-content/80">
        <Globe2 className="mt-1 shrink-0" size={15} aria-hidden="true" />
        {report.urls.length.toLocaleString("fa")} صفحه بررسی شد.{" "}
        {blocked
          ? "دسترسی محدود برای " +
            agents
              .filter((agent) => report.access[agent]?.blocked > 0)
              .join("، ") +
            "."
          : full === agents.length
            ? "برای این خزنده‌ها محدودیتی در robots.txt پیدا نشد."
            : "مجوز برخی مسیرها مشخص نیست."}
      </div>
    </section>
  );
}
