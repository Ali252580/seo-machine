import { useState } from "react";
import { ArrowLeft, TrendingDown } from "lucide-react";
import { defaultPolicy, type Policy } from "@/shared/automationPolicy";
import {
  ReportHeading,
  ReportFilters,
  ReportEmpty,
  SummaryNumbers,
  disclosure,
  panel,
} from "./AutomationUI";
import { useSources } from "./AutomationCalendar";
import { DecisionActions } from "./DecisionActions";
import { diagnose } from "@/shared/searchDecision";
import { getProjectAutomation } from "@/serverFunctions/automation";
import { ExternalUrlCell } from "@/client/components/table/url";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { getSearchPerformanceChanges } from "@/serverFunctions/searchPerformance";
import { formatPersianDate } from "@/shared/format";
import {
  type SearchChangesReport,
  formatCount,
  formatCtr,
  formatPosition,
} from "@/client/features/search-performance/SearchPerformanceColumns";

const comparison = { dateRange: "last_28_days", country: "irn" } as const;

// Keep the original position for report.refs when filtering or hiding rows.
function topLosses(
  rows: SearchChangesReport["groups"]["losses"],
  policy: Policy,
  critical?: readonly string[],
) {
  const output = [];
  for (const [
    index,
    { key, current, previous, clickChange },
  ] of rows.entries()) {
    if (
      !current ||
      !previous ||
      clickChange == null ||
      clickChange >= 0 ||
      !/^https?:\/\//i.test(key)
    )
      continue;
    output.push({
      key,
      current,
      previous,
      clickChange,
      index,
      ...diagnose(previous, current, policy, critical?.includes(key)),
    });
    if (output.length === 5) break;
  }
  return output;
}
export function SearchConsoleActions({ projectId }: { projectId: string }) {
  const sources = useSources(projectId);
  const query = useQuery({
    queryKey: ["searchPerformanceChanges", projectId, "page", comparison],
    queryFn: () =>
      getSearchPerformanceChanges({
        data: { projectId, dimension: "page", ...comparison },
      }),
    staleTime: 5 * 60 * 1000,
  });
  const settings = useQuery({
    queryKey: ["projectAutomation", projectId],
    queryFn: () => getProjectAutomation({ data: { projectId } }),
  });
  const [filter, setFilter] = useState("all");
  const policy = settings.data?.policy ?? defaultPolicy;
  const report = query.data?.connected ? query.data : undefined;
  const losses = topLosses(
    report?.groups.losses ?? [],
    policy,
    sources.data?.critical,
  );
  const review = losses.filter((r) => r.state !== "low_sample").length;
  const shown = losses.filter(
    (r) =>
      filter === "all" ||
      (filter === "monitor"
        ? r.state === "low_sample"
        : r.state !== "low_sample"),
  );
  return (
    <section
      id="search-console-actions"
      aria-labelledby="search-console-actions-title"
      className="space-y-4"
    >
      <div className={panel}>
        <ReportHeading
          id="search-console-actions-title"
          title="اقدام‌های سرچ کنسول"
          detail="افت کلیک در دو دورهٔ ۲۸ روزه · ایران · همهٔ دستگاه‌ها"
        >
          <Link
            to="/p/$projectId/search-performance"
            params={{ projectId }}
            className="btn btn-soft btn-primary btn-sm min-h-11 w-full sm:w-auto"
          >
            گزارش کامل سرچ کنسول <ArrowLeft size={16} aria-hidden />
          </Link>
        </ReportHeading>
        {report?.scope.truncated && (
          <p role="status" className="border-s-2 border-warning ps-3">
            سقف نمونه پر شده است. نتیجهٔ مقایسه قطعی نیست.
          </p>
        )}
        {report && (
          <div className="grid gap-2 @[42rem]:flex @[42rem]:flex-wrap @[42rem]:items-center @[42rem]:justify-between">
            {losses.length > 0 && (
              <ReportFilters
                name="نوع اقدام"
                value={filter}
                onChange={setFilter}
                options={[
                  ["all", "همه", losses.length],
                  ["review", "بررسی", review],
                  ["monitor", "فقط پایش", losses.length - review],
                ]}
              />
            )}
            <SampleDetails report={report} policy={policy} />
          </div>
        )}
      </div>
      {query.isPending ? (
        <p role="status" className="text-sm">
          در حال بررسی افت کلیک صفحات…
        </p>
      ) : query.isError ? (
        <div className="flex flex-wrap items-center gap-2 text-sm" role="alert">
          <span>دادهٔ سرچ کنسول دریافت نشد.</span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => void query.refetch()}
          >
            دریافت دوباره
          </button>
        </div>
      ) : !report ? (
        <ReportEmpty>برای اتصال سرچ کنسول، گزارش کامل را باز کنید.</ReportEmpty>
      ) : !losses.length ? (
        <ReportEmpty>
          در صفحات مشترک دو دوره، افت کلیکی برای نمایش پیدا نشد.
        </ReportEmpty>
      ) : !shown.length ? (
        <ReportEmpty>
          در این گروه صفحه‌ای وجود ندارد. فیلتر «همه» را انتخاب کنید.
        </ReportEmpty>
      ) : (
        <ul className="space-y-3">
          {shown.map(
            ({
              key,
              previous,
              current,
              clickChange,
              index,
              state,
              instruction,
              ctrEffect,
              impressionEffect,
            }) => {
              return (
                <li key={key} className={panel}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-base font-bold">
                      <TrendingDown
                        size={19}
                        aria-hidden
                        className="text-error"
                      />
                      افت {formatCount(-clickChange)} کلیک
                    </h3>
                    <span
                      className={
                        "badge badge-soft " +
                        (state === "low_sample"
                          ? "badge-neutral"
                          : "badge-primary")
                      }
                    >
                      {stateLabels[state]}
                    </span>
                  </div>
                  <div className="mt-1!">
                    <ExternalUrlCell
                      value={key}
                      wrap
                      className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
                    />
                  </div>
                  <div className="grid items-start gap-3 lg:grid-cols-2 lg:gap-6">
                    <ClickMetrics previous={previous} current={current} />
                    <div className="space-y-2">
                      <p className="text-sm leading-7">{instruction}</p>
                      <details className={disclosure}>
                        <summary>سهم نمایش و نرخ کلیک در تغییر کلیک‌ها</summary>
                        <dl className="space-y-1">
                          {(
                            [
                              ["تغییر نمایش", impressionEffect],
                              ["تغییر نرخ کلیک", ctrEffect],
                            ] as const
                          ).map(([name, value]) => (
                            <div
                              key={name}
                              className="flex flex-wrap justify-between gap-1"
                            >
                              <dt>{name}</dt>
                              <dd className="font-semibold">
                                <bdi dir="ltr">
                                  {value.toLocaleString("fa", {
                                    maximumFractionDigits: 1,
                                    signDisplay: "exceptZero",
                                  })}
                                </bdi>{" "}
                                کلیک
                              </dd>
                            </div>
                          ))}
                        </dl>
                        <p className="mt-1 text-base-content/75">
                          این تفکیک علت افت را ثابت نمی‌کند.
                        </p>
                      </details>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 border-t border-base-300 pt-3">
                    <Link
                      to="/p/$projectId/search-performance"
                      params={{ projectId }}
                      search={{ focusPage: key }}
                      className="btn btn-primary btn-sm min-h-11 w-full sm:w-auto"
                    >
                      دیدن عبارت‌های افت‌کرده{" "}
                      <ArrowLeft size={16} aria-hidden />
                    </Link>
                    {state !== "low_sample" && settings.data?.canManage && (
                      <DecisionActions
                        projectId={projectId}
                        source="gsc"
                        id={report.refs[index]}
                        snapshot={report.scope.snapshotId}
                      />
                    )}
                  </div>
                </li>
              );
            },
          )}
        </ul>
      )}
    </section>
  );
}

const stateLabels: Record<string, string> = {
  low_sample: "فقط پایش",
  technical: "بررسی فنی",
  protect: "حفظ رتبه",
  review: "نیازمند بررسی",
};
type Metrics = {
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
};
function ClickMetrics({
  previous,
  current,
}: {
  previous: Metrics;
  current: Metrics;
}) {
  const rows = [
    ["کلیک", formatCount(previous.clicks), formatCount(current.clicks)],
    [
      "نمایش",
      formatCount(previous.impressions),
      formatCount(current.impressions),
    ],
    ["نرخ کلیک", formatCtr(previous.ctr), formatCtr(current.ctr)],
    [
      "میانگین رتبه",
      formatPosition(previous.position),
      formatPosition(current.position),
    ],
  ];
  return (
    <table className="w-full table-fixed text-center text-sm leading-6 tabular-nums">
      <caption className="sr-only">
        مقایسهٔ عملکرد صفحه در دو دورهٔ ۲۸ روزه
      </caption>
      <thead className="bg-base-200/70 text-base-content/75">
        <tr>
          {["شاخص", "دورهٔ قبل", "دورهٔ اخیر"].map((label) => (
            <th
              key={label}
              scope="col"
              className="py-1.5 font-medium first:rounded-s-lg first:text-start first:ps-2 last:rounded-e-lg"
            >
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(([metric, oldValue, value]) => (
          <tr
            key={metric}
            className="border-b border-base-200 last:border-none"
          >
            <th scope="row" className="py-1 ps-2 text-start font-medium">
              {metric}
            </th>
            <td className="text-base-content/70">{oldValue}</td>
            <td className="font-bold">{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
function SampleDetails({
  report,
  policy,
}: {
  report: SearchChangesReport;
  policy: Policy;
}) {
  const { sample } = report.groups;
  return (
    <details className={disclosure + " open:basis-full"}>
      <summary>تاریخ مقایسه، نمونه و آستانهٔ افت</summary>
      <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
        {(["previous", "current"] as const).map((key) => (
          <p key={key}>
            <strong className="me-2">
              {key === "previous" ? "دورهٔ قبل" : "دورهٔ اخیر"}
            </strong>
            {formatPersianDate(report.periods[key].startDate)} تا{" "}
            {formatPersianDate(report.periods[key].endDate)}
          </p>
        ))}
      </div>
      <SummaryNumbers
        items={[
          ["کل صفحات", formatCount(sample.union)],
          ["مشترک", formatCount(sample.common)],
          ["فقط دورهٔ قبل", formatCount(sample.previousOnly)],
          ["فقط دورهٔ اخیر", formatCount(sample.currentOnly)],
        ]}
      />
      <p>
        داده‌های نهایی جست‌وجوی وب به وقت اقیانوس آرام است. حداکثر ۵ صفحه از
        ردیف‌های برتر دو دوره نمایش داده می‌شود. نبود ردیف به معنی صفر نیست.
      </p>
      <p>
        حداقل کلیک دورهٔ قبل {formatCount(policy.baseline)} و حداقل افت{" "}
        {formatCount(policy.drop)} کلیک است.
        {policy.relative > 0 &&
          " حداقل افت نسبی " +
            policy.relative.toLocaleString("fa") +
            "٪ است."}{" "}
        نمونه‌های کوچک فقط پایش می‌شوند.
      </p>
    </details>
  );
}
