import { Results } from "./OpportunityResults";
import { useEffect, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import {
  WorkspaceTitle,
  headerAction,
} from "@/client/components/WorkspaceTitle";
import { SearchConsoleConnectionCard } from "@/client/features/gsc/SearchConsoleConnectionCard";
import { getQuickWins } from "@/serverFunctions/searchPerformance";
import { ScopeNote } from "./ScopeNote";
import type { SearchPerformanceDateRange } from "@/types/schemas/search-performance";
const ranges = [
  ["last_7_days", "۷ روز"],
  ["last_28_days", "۲۸ روز"],
  ["last_3_months", "۳ ماه"],
] as const;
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
            عملکرد عبارت‌ها در جست‌وجوی وب گوگل، به تفکیک صفحه
          </p>
          <div className="flex flex-wrap gap-2">
            <select
              className="select min-h-11 w-auto max-w-full"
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
              className="select min-h-11 w-auto max-w-full"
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
              <ScopeNote
                scope={{
                  ...first.scope,
                  received: pairs.length,
                  truncated: hasNextPage,
                }}
              />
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
                scope={first.scope}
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
