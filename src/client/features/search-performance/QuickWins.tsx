import { useEffect, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Download, RefreshCw, ArrowUpLeft } from "lucide-react";
import {
  WorkspaceTitle,
  headerAction,
} from "@/client/components/WorkspaceTitle";
import { ExternalUrlCell, shortPageLabel } from "@/client/components/table/url";
import { SearchConsoleConnectionCard } from "@/client/features/gsc/SearchConsoleConnectionCard";
import { buildCsv, downloadCsv } from "@/client/lib/csv";
import { getQuickWins } from "@/serverFunctions/searchPerformance";
import { actionFor, quickWins } from "@/shared/quickWins";
import type { QueryPair } from "@/shared/queryInsights";
import { formatPersianDate } from "@/shared/format";
import type { SearchPerformanceDateRange } from "@/types/schemas/search-performance";
const fmt = (n: number) =>
  n.toLocaleString("fa-IR", { maximumFractionDigits: 2 });
const ranges = [
  ["last_7_days", "۷ روز"],
  ["last_28_days", "۲۸ روز"],
  ["last_3_months", "۳ ماه"],
] as const;
function save(rows: QueryPair[]) {
  downloadCsv(
    "quick-wins.csv",
    buildCsv(
      [
        "عبارت",
        "صفحه",
        "نمایش",
        "کلیک",
        "نرخ کلیک (درصد)",
        "میانگین جایگاه",
        "اقدام",
      ],
      rows.map((r) => [
        r.query,
        r.page,
        r.impressions,
        r.clicks,
        (100 * r.clicks) / r.impressions,
        r.position,
        actionFor(r).advice,
      ]),
    ),
  );
}
function OpportunityCard({
  row,
  projectId,
  index,
}: {
  row: QueryPair;
  projectId: string;
  index: number;
}) {
  const { label, advice } = actionFor(row);
  const ctr = (100 * row.clicks) / row.impressions;
  return (
    <li className="space-y-4 rounded-2xl border border-base-300 bg-base-100 p-4 sm:p-5 shadow-sm">
      <div className="grid items-center gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,0.9fr)]">
        <div className="flex items-start gap-3 min-w-0">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 font-bold text-primary">
            {fmt(index + 1)}
          </span>
          <div className="min-w-0">
            <h2 className="font-bold wrap-anywhere">
              <bdi>{row.query}</bdi>
            </h2>
            <ExternalUrlCell
              value={row.page}
              className="inline-flex max-w-full items-center gap-1 text-xs link link-primary"
            />
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-y-3 sm:grid-cols-4 rounded-xl bg-base-200/60 py-3 text-center text-xs">
          {[
            ["میانگین جایگاه", fmt(row.position)],
            ["نمایش", fmt(row.impressions)],
            ["کلیک", fmt(row.clicks)],
            [
              "نرخ کلیک",
              ctr > 0 && ctr < 0.01 ? "کمتر از ۰٫۰۱٪" : fmt(ctr) + "٪",
            ],
          ].map(([title, value]) => (
            <div key={title}>
              <dt className="text-base-content/65">{title}</dt>
              <dd className="mt-1 text-sm font-bold tabular-nums wrap-anywhere">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3 border-t border-base-200 pt-3">
        <div className="min-w-0 flex-1 basis-72 text-sm leading-7 wrap-anywhere">
          <strong className="text-primary">{label}</strong>
          <p>{advice}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            className="btn btn-sm btn-ghost"
            to="/p/$projectId/search-performance"
            params={{ projectId }}
            search={{ focusPage: row.page }}
          >
            تحلیل صفحه
          </Link>
          <Link
            className="btn btn-sm btn-primary"
            to="/p/$projectId/content"
            params={{ projectId }}
            search={{
              page: row.page,
              title: shortPageLabel(row.page),
              keyword: row.query.slice(0, 100),
              mode: "page",
              brief: advice.slice(0, 500),
            }}
          >
            بهبود صفحه <ArrowUpLeft size={15} />
          </Link>
        </div>
      </div>
    </li>
  );
}
function Results({
  pairs,
  projectId,
  partial,
}: {
  pairs: QueryPair[];
  projectId: string;
  partial: boolean;
}) {
  const [minimum, setMinimum] = useState(10);
  const [mode, setMode] = useState("all");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(10);
  const { count, rows } = quickWins(pairs, minimum);
  const filtered = rows.filter(
    (r) =>
      (mode === "all" ||
        (mode === "zero"
          ? r.clicks === 0
          : mode === "near"
            ? r.position > 10
            : r.position <= 10)) &&
      (r.query + " " + r.page)
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  return (
    <>
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {[
          ["عبارت و صفحهٔ بررسی‌شده", count],
          ["فرصت رشد", rows.length],
          ["صفحهٔ متمایز", new Set(rows.map((r) => r.page)).size],
        ].map(([label, n]) => (
          <div
            className="rounded-xl border border-base-300 bg-base-100 p-3 sm:p-4"
            key={label}
          >
            <div className="text-xs text-base-content/70">{label}</div>
            <div className="mt-1 text-xl font-bold">{fmt(Number(n))}</div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          className="input min-w-0 flex-1 basis-48"
          type="search"
          aria-label="جست‌وجوی عبارت یا نشانی"
          placeholder="جست‌وجوی عبارت یا نشانی…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="select w-auto"
          aria-label="نوع فرصت"
          value={mode}
          onChange={(e) => setMode(e.target.value)}
        >
          <option value="all">همهٔ فرصت‌ها</option>
          <option value="top">جایگاه ۴ تا ۱۰</option>
          <option value="near">نزدیک به ۱۰ نتیجهٔ اول</option>
          <option value="zero">بدون کلیک</option>
        </select>
        <select
          className="select w-auto"
          aria-label="حداقل نمایش"
          value={minimum}
          onChange={(e) => setMinimum(Number(e.target.value))}
        >
          {[1, 10, 50, 100, 500].map((n) => (
            <option key={n} value={n}>
              حداقل {fmt(n)} نمایش
            </option>
          ))}
        </select>
        <button
          className="btn btn-outline"
          disabled={!filtered.length}
          onClick={() => save(filtered)}
        >
          <Download size={16} /> CSV
        </button>
      </div>
      <p className="text-xs leading-6 text-base-content/70">
        {fmt(filtered.length)} نتیجه · مرتب‌شده بر اساس تعداد نمایش منهای کلیک،
        سپس جایگاه بهتر. این عدد پیش‌بینی کلیک آینده نیست.
      </p>
      {filtered.length === 0 ? (
        <p className="rounded-xl bg-base-200 p-5 text-sm" role="status">
          {partial
            ? "در داده‌های دریافت‌شده هنوز موردی با این شرایط پیدا نشد."
            : !count
              ? "سرچ کنسول برای این بازه و کشور داده‌ای برنگرداند."
              : "فرصتی با این شرایط پیدا نشد. حداقل نمایش یا فیلترها را تغییر دهید."}
        </p>
      ) : (
        <ol className="space-y-3">
          {filtered.slice(0, limit).map((row, index) => (
            <OpportunityCard
              key={JSON.stringify([row.query, row.page])}
              row={row}
              index={index}
              projectId={projectId}
            />
          ))}
        </ol>
      )}
      {limit < filtered.length && (
        <button
          className="btn btn-outline w-full"
          onClick={() => setLimit(limit + 10)}
        >
          نمایش نتایج بیشتر
        </button>
      )}
    </>
  );
}
export function QuickWins({ projectId }: { projectId: string }) {
  const [dateRange, setRange] =
    useState<SearchPerformanceDateRange>("last_28_days");
  const [country, setCountry] = useState("irn");
  const query = useInfiniteQuery({
    queryKey: ["searchPerformance", projectId, "quickWins", dateRange, country],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      getQuickWins({
        data: {
          projectId,
          dateRange,
          country: country || undefined,
          startRow: pageParam,
        },
      }),
    getNextPageParam: (last) =>
      last.connected ? (last.next ?? undefined) : undefined,
    staleTime: 300000,
    retry: 1,
  });
  const { hasNextPage, fetchNextPage, isFetching, isError } = query;
  const pages = query.data?.pages ?? [];
  const batches = pages.length;
  useEffect(() => {
    if (hasNextPage && !isFetching && !isError && batches < 3)
      void fetchNextPage();
  }, [hasNextPage, isFetching, isError, batches, fetchNextPage]);
  const first = pages[0];
  const pairs = pages.flatMap((p) => (p.connected ? p.entries : []));
  const disconnected = pages.some((p) => !p.connected);
  const mixed =
    first?.connected &&
    pages.some(
      (p) =>
        p.connected &&
        (p.siteUrl !== first.siteUrl ||
          p.range.startDate !== first.range.startDate ||
          p.range.endDate !== first.range.endDate),
    );
  return (
    <div className="overflow-auto px-4 py-4 pb-24 md:px-6">
      <main className="mx-auto max-w-7xl space-y-4" dir="rtl">
        <WorkspaceTitle
          kind="performance"
          title="فرصت‌های رشد سریع"
          detail={
            isError
              ? "گزارش کامل نشد"
              : disconnected
                ? "اتصال به سرچ کنسول لازم است"
                : mixed
                  ? "بازه یا سایت تغییر کرد"
                  : isFetching
                    ? "در حال بررسی عبارت‌ها…"
                    : first
                      ? pairs.length.toLocaleString("fa") + " ردیف دریافت شد"
                      : undefined
          }
        >
          <button
            className={headerAction}
            disabled={isFetching}
            onClick={() => void query.refetch()}
          >
            <RefreshCw size={16} /> به‌روزرسانی
          </button>
        </WorkspaceTitle>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm leading-7">
            عبارت‌هایی با میانگین جایگاه ۴ تا ۱۵ در جست‌وجوی وب گوگل، به تفکیک
            صفحه
          </p>
          <div className="flex flex-wrap gap-2">
            <select
              className="select select-sm w-auto"
              value={dateRange}
              aria-label="بازهٔ گزارش"
              onChange={(e) =>
                setRange(
                  ranges.find(([key]) => key === e.target.value)?.[0] ??
                    dateRange,
                )
              }
            >
              {ranges.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            <select
              className="select select-sm w-auto"
              aria-label="کشور"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
            >
              <option value="irn">ایران</option>
              <option value="">همهٔ کشورها</option>
            </select>
          </div>
        </div>
        {isFetching && (
          <p role="status" className="text-sm">
            <span className="loading loading-spinner loading-xs" /> دریافت داده
            از سرچ کنسول…
          </p>
        )}
        {(isError || mixed) && (
          <div role="alert" className="alert alert-warning">
            دریافت گزارش کامل نشد.{" "}
            <button className="btn btn-sm" onClick={() => void query.refetch()}>
              تلاش مجدد
            </button>
          </div>
        )}
        {disconnected ? (
          <SearchConsoleConnectionCard projectId={projectId} />
        ) : (
          first?.connected &&
          !mixed && (
            <>
              <p className="text-xs leading-6 text-base-content/70 wrap-anywhere">
                دادهٔ نهایی سرچ کنسول · <bdi>{first.siteUrl}</bdi> ·{" "}
                {formatPersianDate(first.range.startDate)} تا{" "}
                {formatPersianDate(first.range.endDate)} · همهٔ دستگاه‌ها
              </p>
              {hasNextPage && (
                <div className="flex items-center flex-wrap gap-3 text-sm text-base-content/70">
                  بخشی از داده‌ها دریافت شده است.
                  {!isFetching && (
                    <button
                      className="btn btn-sm"
                      onClick={() => void fetchNextPage()}
                    >
                      دریافت ادامه از گوگل
                    </button>
                  )}
                </div>
              )}
              <Results
                key={dateRange + country}
                projectId={projectId}
                partial={hasNextPage}
                pairs={pairs}
              />
            </>
          )
        )}
      </main>
    </div>
  );
}
