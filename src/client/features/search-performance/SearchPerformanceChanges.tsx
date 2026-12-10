import { ExternalUrlCell, shortPageLabel } from "@/client/components/table/url";
import { useState } from "react";
import { formatPersianDate } from "@/shared/format";
import {
  formatCount,
  formatCtr,
  formatPosition,
  type SearchChangesReport,
} from "./SearchPerformanceColumns";

type Group = keyof SearchChangesReport["groups"];
const groups = {
  losses: "افت کلیک",
  gains: "رشد کلیک",
  onePeriod: "دادهٔ یک دوره",
} satisfies Record<Group, string>;
const groupKeys: Group[] = ["losses", "gains", "onePeriod"];

function MetricComparison({
  label,
  previous,
  current,
}: {
  label: string;
  previous?: string;
  current?: string;
}) {
  return (
    <td
      role="cell"
      className="block rounded-lg bg-base-200/60 p-2 whitespace-nowrap tabular-nums md:table-cell md:bg-transparent"
    >
      <span
        className="block text-xs text-base-content/65 md:hidden"
        aria-hidden="true"
      >
        {label}
      </span>
      <span className="sr-only">
        دورهٔ قبل {previous ?? "بدون داده"}، دورهٔ فعلی {current ?? "بدون داده"}
      </span>
      <bdi dir="ltr" aria-hidden="true">
        <span className="text-base-content/65">{previous ?? "—"}</span>
        {" → "}
        <strong>{current ?? "—"}</strong>
      </bdi>
    </td>
  );
}

export function SearchPerformanceChanges({
  report,
  onInspectPage,
}: {
  report: SearchChangesReport;
  onInspectPage?: (page: string) => void;
}) {
  const [selectedGroup, setSelectedGroup] = useState<Group>();
  const group =
    selectedGroup ??
    groupKeys.find((key) => report.groups[key].length) ??
    "losses";
  const rows = report.groups[group];
  const { current, previous } = report.periods;
  const isPage = report.dimension === "page";
  const label = isPage ? "صفحه" : "عبارت جست‌وجو";

  return (
    <section
      aria-labelledby="page-changes-heading"
      className="min-w-0 space-y-4 p-4"
    >
      <div>
        <h2 id="page-changes-heading" className="font-semibold">
          {isPage
            ? "کدام صفحات بیشترین تغییر را داشتند؟"
            : "کدام عبارت‌های این صفحه بیشترین تغییر را داشتند؟"}
        </h2>
        <div className="mt-1 flex flex-wrap gap-x-4 text-sm leading-7 text-base-content/75">
          <p>
            دورهٔ قبل {formatPersianDate(previous.startDate)} تا{" "}
            {formatPersianDate(previous.endDate)}
          </p>
          <p>
            دورهٔ فعلی {formatPersianDate(current.startDate)} تا{" "}
            {formatPersianDate(current.endDate)}
          </p>
        </div>
      </div>
      <div
        role="group"
        aria-label="نوع تغییر کلیک"
        className="flex flex-wrap gap-2"
      >
        {groupKeys.map((key) => (
          <button
            type="button"
            key={key}
            className={`btn btn-sm min-h-10 ${group === key ? "btn-primary" : "btn-outline"}`}
            aria-pressed={group === key}
            onClick={() => setSelectedGroup(key)}
          >
            {groups[key]}
            <span className="tabular-nums">
              {report.groups[key].length.toLocaleString("fa-IR")}
            </span>
          </button>
        ))}
      </div>
      {rows.length ? (
        <div
          className="overflow-x-auto rounded-lg border border-base-300"
          tabIndex={0}
          role="region"
          aria-label={`جدول ${groups[group]} بر اساس ${label}`}
        >
          <table role="table" className="table table-sm block md:table">
            <caption className="sr-only">
              مقایسهٔ دورهٔ قبل و دورهٔ فعلی
            </caption>
            <thead
              role="rowgroup"
              className="sr-only bg-base-200 md:not-sr-only md:table-header-group"
            >
              <tr role="row">
                <th role="columnheader" scope="col" className="min-w-56">
                  {label}
                </th>
                <th role="columnheader" scope="col">
                  تغییر کلیک
                </th>
                <th role="columnheader" scope="col">
                  کلیک
                </th>
                <th role="columnheader" scope="col">
                  نمایش
                </th>
                <th role="columnheader" scope="col">
                  نرخ کلیک
                </th>
                <th role="columnheader" scope="col">
                  میانگین جایگاه
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup" className="block md:table-row-group">
              {rows.map(
                ({ key, current, previous, clickChange, lossSignal }) => (
                  <tr
                    role="row"
                    key={key}
                    className="grid grid-cols-2 gap-2 p-3 md:table-row"
                  >
                    <th
                      role="rowheader"
                      scope="row"
                      className="col-span-2 block min-w-0 p-0 pb-1 align-top font-normal md:table-cell md:max-w-96 md:p-2"
                    >
                      <bdi
                        dir={isPage ? "ltr" : "auto"}
                        className="block wrap-anywhere text-xs font-medium"
                      >
                        {isPage ? <ExternalUrlCell value={key} /> : key}
                      </bdi>
                      {onInspectPage && isPage && (
                        <button
                          type="button"
                          className="link link-primary mt-2 py-1 text-xs"
                          aria-label={`دیدن تغییرات عبارت‌های صفحهٔ ${shortPageLabel(key)}`}
                          onClick={() => onInspectPage(key)}
                        >
                          تغییرات عبارت‌های این صفحه
                        </button>
                      )}
                      {lossSignal && (
                        <p className="mt-1 text-xs text-base-content/75">
                          {lossSignal === "impressions"
                            ? "سهم بیشتر از کاهش نمایش"
                            : "سهم بیشتر از کاهش نرخ کلیک"}
                        </p>
                      )}
                    </th>
                    <td
                      role="cell"
                      className="col-span-2 flex items-center justify-between gap-2 border-b border-base-300 p-0 pb-2 whitespace-nowrap font-semibold tabular-nums md:table-cell md:border-none md:p-2"
                    >
                      <span
                        className="text-xs font-medium text-base-content/70 md:hidden"
                        aria-hidden="true"
                      >
                        تغییر کلیک
                      </span>
                      {clickChange === null ? (
                        <span className="text-xs font-normal text-base-content/65">
                          دادهٔ یک دوره
                        </span>
                      ) : (
                        <bdi
                          dir="ltr"
                          className={
                            clickChange < 0 ? "text-error" : "text-success"
                          }
                        >
                          {clickChange > 0 ? "+" : "−"}
                          {formatCount(Math.abs(clickChange))}
                        </bdi>
                      )}
                    </td>
                    <MetricComparison
                      label="کلیک"
                      previous={
                        previous ? formatCount(previous.clicks) : undefined
                      }
                      current={
                        current ? formatCount(current.clicks) : undefined
                      }
                    />
                    <MetricComparison
                      label="نمایش"
                      previous={
                        previous ? formatCount(previous.impressions) : undefined
                      }
                      current={
                        current ? formatCount(current.impressions) : undefined
                      }
                    />
                    <MetricComparison
                      label="نرخ کلیک"
                      previous={
                        previous?.impressions
                          ? formatCtr(previous.ctr)
                          : undefined
                      }
                      current={
                        current?.impressions
                          ? formatCtr(current.ctr)
                          : undefined
                      }
                    />
                    <MetricComparison
                      label="میانگین جایگاه"
                      previous={
                        previous?.position
                          ? formatPosition(previous.position)
                          : undefined
                      }
                      current={
                        current?.position
                          ? formatPosition(current.position)
                          : undefined
                      }
                    />
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-base-300 p-4 text-sm">
          در داده‌های فعلی سرچ کنسول موردی در این گروه پیدا نشد.
        </p>
      )}
      <div className="space-y-1 text-xs leading-6 text-base-content/75">
        <p>
          در هر جفت عدد، سمت چپ دورهٔ قبل و سمت راست دورهٔ فعلی است. تا{" "}
          {report.rowLimit.toLocaleString("fa-IR")} {label} با بیشترین کلیک از
          هر دوره بررسی می‌شود. هر گروه حداکثر{" "}
          {report.groupLimit.toLocaleString("fa-IR")} نتیجه نشان می‌دهد.
        </p>
        <p>
          تغییر کلیک فقط وقتی محاسبه می‌شود که گوگل برای هر دو دوره ردیف داده
          برگرداند.
        </p>
        {!isPage && (
          <p>
            گوگل برخی عبارت‌ها را نمایش نمی‌دهد. جمع کلیک ردیف‌ها ممکن است از کل
            کلیک‌های صفحه کمتر باشد.
          </p>
        )}
        {group === "losses" && rows.length > 0 && (
          <p>
            {isPage
              ? "اگر نمایش کمتر شده، عبارت‌های افت‌کرده و نمایه‌سازی را بررسی کنید. اگر نرخ کلیک کمتر شده، میانگین جایگاه و ظاهر نتیجهٔ گوگل را برای عبارت‌های اصلی مقایسه کنید."
              : "میانگین جایگاه و ظاهر نتیجهٔ گوگل را برای عبارت‌های دارای بیشترین افت کلیک بررسی کنید."}
          </p>
        )}
      </div>
    </section>
  );
}
