import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { BellRing, Activity } from "lucide-react";
import { getSearchMonitor } from "@/serverFunctions/searchMonitor";
import { formatPersianDate } from "@/shared/format";
import type { SearchSignal } from "@/server/features/gsc/searchSignals";

const num = (n: number) =>
  n.toLocaleString("fa-IR", { maximumFractionDigits: 1 });

function SignalRow({ signal }: { signal: SearchSignal }) {
  const { before, after, kind, query } = signal;
  const position = kind === "position";
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2.5">
      <div className="min-w-0 max-w-full">
        <div className="font-semibold [overflow-wrap:anywhere]">
          {position ? (
            <bdi>{query}</bdi>
          ) : kind === "clicks" ? (
            "کلیک‌های سایت"
          ) : (
            "نمایش‌های سایت"
          )}
        </div>
        <div className="text-xs leading-6 text-base-content/75">
          {position ? "میانگین جایگاه" : "تعداد"} از {num(before)} به{" "}
          {num(after)} رسید.
        </div>
      </div>
      <span className="shrink-0 rounded-lg bg-warning/15 px-2.5 py-1 font-bold">
        {position
          ? num(after - before) + " رتبه افت"
          : num((100 * (before - after)) / before) + "٪ کاهش"}
      </span>
    </li>
  );
}

export function SearchAlerts({
  projectId,
  compact = false,
}: {
  projectId: string;
  compact?: boolean;
}) {
  const { data, isError, isPending } = useQuery({
    queryKey: ["dashboardGscReport", projectId, "monitor"],
    queryFn: () => getSearchMonitor({ data: { projectId } }),
    staleTime: 5 * 60_000,
    refetchInterval: (query) =>
      query.state.data === null ? 60_000 : 15 * 60_000,
    retry: 1,
  });
  if (isPending)
    return (
      <p role="status" className="text-sm">
        در حال بررسی تغییرات سرچ کنسول…
      </p>
    );
  if (isError)
    return (
      <p role="status" className="text-sm">
        دریافت وضعیت پایش سرچ کنسول ممکن نشد.
      </p>
    );
  if (!data) return null;
  const report = data.snapshot;
  const active = data.status === "ok";
  const warn = !active || !!report?.signals.length;
  const Icon = warn ? BellRing : Activity;
  return (
    <section
      aria-label="پایش سرچ کنسول"
      className={`min-w-0 rounded-box border bg-base-100 p-4 text-sm leading-7 ${warn ? "border-warning/70" : "border-base-300"}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="flex items-center gap-2 font-bold">
          <Icon
            size={18}
            className={warn ? "text-warning" : "text-primary"}
            aria-hidden="true"
          />
          {warn ? "هشدارهای سرچ کنسول" : "پایش روزانهٔ سرچ کنسول"}
        </h2>
        {compact && (
          <Link
            className="btn btn-ghost btn-sm min-h-11 text-primary"
            to="/p/$projectId/search-performance"
            params={{ projectId }}
          >
            گزارش کامل
          </Link>
        )}
      </div>
      <p className="text-xs leading-6 text-base-content/70">
        آخرین بررسی{" "}
        {formatPersianDate(data.checkedAt, {
          year: "numeric",
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })}{" "}
        به وقت تهران
      </p>
      {!active && (
        <p role="status">
          {data.status === "access"
            ? "دسترسی گوگل را در تنظیمات اتصال بررسی کنید."
            : data.status === "incomplete"
              ? "برای مقایسه، به ۱۴ روز پیاپی با دادهٔ نهایی نیاز داریم. دادهٔ کافی و به‌روز در دسترس نیست."
              : "دریافت اطلاعات از گوگل انجام نشد. بررسی خودکار دوباره انجام می‌شود."}
        </p>
      )}
      {report && (
        <>
          {!active && <p className="font-semibold">آخرین گزارش معتبر</p>}
          {report.signals.length > 0 ? (
            <ul className="mt-1 divide-y divide-base-300">
              {report.signals.slice(0, compact ? 3 : undefined).map((s) => (
                <SignalRow key={s.kind + ":" + s.query} signal={s} />
              ))}
            </ul>
          ) : (
            <p>
              {report.compared
                ? "در داده‌های بررسی‌شده افت قابل‌توجهی دیده نشد."
                : "کلیک و نمایش به حد هشدار نرسیدند. برای مقایسهٔ رتبه، عبارت واجد شرایطی پیدا نشد."}
            </p>
          )}
          {compact && report.signals.length > 3 && (
            <p>{num(report.signals.length - 3)} هشدار دیگر در گزارش کامل</p>
          )}
          <p className="text-xs leading-6 text-base-content/75">
            از {formatPersianDate(report.start)} تا{" "}
            {formatPersianDate(report.end)} در مقایسه با{" "}
            {formatPersianDate(report.previousStart)} تا{" "}
            {formatPersianDate(report.previousEnd)}
          </p>
        </>
      )}
      {!compact && (
        <details className="mt-2 text-xs leading-6">
          <summary className="cursor-pointer py-2 font-medium">
            چه تغییراتی هشدار می‌گیرند؟
          </summary>
          <p>
            پایش کل سایت با داده‌های نهایی جست‌وجوی وب انجام می‌شود و به
            فیلترهای این صفحه وابسته نیست. افت میانگین جایگاه از ۳ رتبه به بالا
            برای عبارت‌هایی بررسی می‌شود که هفتهٔ قبل میان ۲۰ نتیجهٔ اول
            بوده‌اند و در هر هفته حداقل ۵۰ نمایش داشته‌اند.
          </p>
          <p>
            کاهش حداقل ۳۰ درصدی کلیک یا نمایش وقتی هشدار دارد که دست‌کم ۱۰ کلیک
            یا ۱۰۰ نمایش از دست رفته باشد. در هر هفته حداکثر ۱۰۰۰ عبارت از گوگل
            می‌گیریم و ۱۰ افت بزرگ رتبه را نشان می‌دهیم.
          </p>
          {report && (
            <p>
              تعداد عبارت‌های مقایسه‌شده {num(report.compared)} است.
              {report.limited
                ? " گزارش گوگل به سقف دریافت عبارت رسیده است."
                : ""}
            </p>
          )}
        </details>
      )}
    </section>
  );
}
