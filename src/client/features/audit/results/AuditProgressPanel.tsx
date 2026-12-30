import { keys as typedKeys } from "remeda";
import { ExternalUrlCell } from "@/client/components/table/url";
import { auditIssueCopy } from "@/shared/auditIssueCopy";
import type { AuditResultsData } from "./types";

type Progress = NonNullable<AuditResultsData["progress"]>;
type Item = Progress["top"][number];
const labels = {
  new: "تازه",
  persistent: "تکراری",
  observed: "بدون سابقهٔ قابل مقایسه",
  absent: "دیگر دیده نشد",
  unknown: "نیازمند بررسی دوباره",
};
const date = new Intl.DateTimeFormat("fa-IR", {
  timeZone: "Asia/Tehran",
  dateStyle: "medium",
  timeStyle: "short",
});
const fmt = (n: number) => n.toLocaleString("fa-IR");
function PageLinks({ item }: { item: Item }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 text-sm">
      <ExternalUrlCell
        value={item.url}
        label={item.title}
        className="inline-flex max-w-full items-center gap-1 link link-primary"
      />
      {item.target && (
        <>
          <span>مقصد خراب</span>
          <ExternalUrlCell
            value={item.target}
            className="inline-flex max-w-full items-center gap-1 link link-primary"
          />
        </>
      )}
    </div>
  );
}

export function AuditProgressPanel({ report }: { report: Progress }) {
  return (
    <section
      aria-label="اولویت‌های ممیزی"
      className="min-w-0 space-y-3 rounded-2xl border border-base-300 bg-base-100 p-4 sm:p-5"
    >
      <h2 className="text-base font-semibold">از کدام صفحه شروع کنیم؟</h2>
      {report.top.length === 0 && (
        <p className="text-sm">
          در بخش قابل بررسی این خزش، موردی برای اولویت‌بندی پیدا نشد.
        </p>
      )}
      <ol className="grid gap-3 lg:grid-cols-3">
        {report.top.map((item, index) => {
          const [title, action] = auditIssueCopy(item.type);
          return (
            <li
              key={item.url}
              className="min-w-0 space-y-2 rounded-xl bg-base-200/60 p-3"
            >
              <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                <span className="badge badge-sm badge-primary">
                  اولویت {fmt(index + 1)}
                </span>
                {title}
                {item.groupSize && (
                  <span className="badge badge-sm badge-outline">
                    {fmt(item.groupSize)} صفحه در این گروه
                  </span>
                )}
                {item.change !== "observed" && (
                  <span className="badge badge-sm badge-outline">
                    {labels[item.change]}
                  </span>
                )}
              </div>
              <PageLinks item={item} />
              <p className="text-sm leading-6 text-base-content/80">{action}</p>
            </li>
          );
        })}
      </ol>
      {report.previousAt ? (
        <>
          <p className="text-xs leading-6 text-base-content/75">
            مقایسهٔ {date.format(new Date(report.previousAt))} با{" "}
            {date.format(new Date(report.currentAt))} ·{" "}
            {fmt(report.matchedPages)} نشانی مشترک با پاسخ قابل بررسی
          </p>
          {report.baselineStats &&
            report.baselineStats.raw > report.baselineStats.unique && (
              <p className="text-xs leading-6">
                از {fmt(report.baselineStats.raw)} مورد ثبت‌شدهٔ قبلی،{" "}
                {fmt(report.baselineStats.unique)} مورد مستقل بررسی شد.{" "}
                {fmt(report.baselineStats.invalid)} مورد تطبیق اشتباه نشانی
                معیار و {fmt(report.baselineStats.skipped)} ردیف تکراری یا فاقد
                شواهد کافی کنار گذاشته شد. این موارد رفع‌شده محسوب نمی‌شوند.
              </p>
            )}
          <div className="grid gap-2 sm:grid-cols-2">
            {typedKeys(labels).map((key) => {
              const count = report.counts[key];
              if (!count && (key === "observed" || key === "unknown"))
                return null;
              const summary = (
                <span className="text-sm">
                  {labels[key]} <strong className="ms-1">{fmt(count)}</strong>
                </span>
              );
              if (!count)
                return (
                  <div
                    key={key}
                    className="rounded-lg border border-base-200 p-3 text-base-content/60"
                  >
                    {summary}
                  </div>
                );
              const examples = report.examples[key] ?? [];
              return (
                <details
                  key={key}
                  className="min-w-0 rounded-lg border border-base-300 p-3"
                >
                  <summary className="cursor-pointer">{summary}</summary>
                  <ul className="mt-2 divide-y divide-base-300">
                    {examples.map((item, i) => (
                      <li className="py-2 text-sm" key={i}>
                        {auditIssueCopy(item.type)[0]}
                        <PageLinks item={item} />
                      </li>
                    ))}
                  </ul>
                  {count > examples.length && (
                    <p className="text-xs">
                      نمایش {fmt(examples.length)} نمونه از {fmt(count)} مورد
                    </p>
                  )}
                </details>
              );
            })}
          </div>
          <details className="text-xs leading-6 text-base-content/75">
            <summary className="cursor-pointer font-medium">
              روش شمارش ایرادها
            </summary>
            <p className="text-xs leading-6 text-base-content/70">
              هر مورد بر اساس نوع ایراد و نشانی صفحه شمرده می‌شود. برای پیوند
              خراب، مقصد هم بررسی می‌شود. تغییر دامنهٔ خزش یا نبود دسترسی
              می‌تواند مانع مقایسه شود.
            </p>
          </details>
        </>
      ) : (
        <p className="text-xs leading-6 text-base-content/70">
          برای مقایسه، پس از اصلاحات ممیزی را از همین نشانی تکرار کنید.
        </p>
      )}
    </section>
  );
}
