import { useState, useEffect } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ChevronDown, SearchCheck } from "lucide-react";
import { QueryResults } from "./QueryResults";
import { getQueryInsights } from "@/serverFunctions/searchPerformance";
import { queryPatterns } from "@/shared/queryInsights";
import {
  QUERY_SEGMENTS,
  type QuerySegment,
  type PageRegexFilter,
  type SearchPerformanceDateRange,
  type SearchPerformanceDevice,
} from "@/types/schemas/search-performance";

const labels: Record<QuerySegment, string> = {
  long: "۸ کلمه و بیشتر",
  question: "پرسشی",
  purchase: "قیمت و خرید",
  all: "همهٔ عبارت‌ها",
};
type Props = {
  projectId: string;
  filters: {
    dateRange: SearchPerformanceDateRange;
    country?: string;
    device?: SearchPerformanceDevice;
    pageRegex?: PageRegexFilter;
  };
  onInspect: (url: string) => void;
};
export function QueryInsights({ projectId, filters, onInspect }: Props) {
  const [segment, setSegment] = useState<QuerySegment>("long");
  const query = useInfiniteQuery({
    queryKey: ["queryInsights", projectId, filters, segment],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      getQueryInsights({
        data: { projectId, ...filters, segment, startRow: pageParam },
      }),
    getNextPageParam: (last) => last.next ?? undefined,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
  // GSC orders by clicks. Fetch past the first batch to expose more low-click pairs.
  const { hasNextPage, fetchNextPage, isFetching, isError } = query;
  const batches = query.data?.pages.length ?? 0;
  useEffect(() => {
    if (hasNextPage && batches < 3 && !isFetching && !isError)
      void fetchNextPage();
  }, [hasNextPage, batches, isFetching, isError, fetchNextPage]);
  const pairs = query.data?.pages.flatMap((p) => p.entries);
  return (
    <details
      open
      className="min-w-0 rounded-2xl border border-primary/20 bg-base-100 text-sm group/insights"
    >
      <summary className="flex items-center cursor-pointer gap-2 p-4 font-bold">
        <span className="rounded-xl bg-primary/10 text-primary p-2">
          <SearchCheck size={18} />
        </span>
        تحلیل عبارت‌های جست‌وجو
        <ChevronDown className="ms-auto size-4 group-open/insights:rotate-180" />
      </summary>
      <div className="px-3 pb-4 sm:px-4 space-y-3">
        <div
          className="grid grid-cols-2 sm:grid-cols-4 bg-base-200 rounded-xl p-1 gap-1"
          role="group"
          aria-label="نوع عبارت"
        >
          {QUERY_SEGMENTS.map((s) => (
            <button
              type="button"
              key={s}
              onClick={() => setSegment(s)}
              aria-pressed={s === segment}
              className={
                "rounded-lg py-2 px-1 text-xs font-medium " +
                (segment === s
                  ? "bg-base-100 shadow-sm text-primary"
                  : "hover:bg-base-100/60")
              }
            >
              {labels[s]}
            </button>
          ))}
        </div>
        <p className="text-xs leading-6 text-base-content/70">
          {segment === "long"
            ? "عبارت‌های بلند لزوماً پرسش نیستند. "
            : segment === "question"
              ? "عبارت‌های دارای واژه یا علامت پرسش. "
              : ""}
          هر ردیف یک عبارت و صفحهٔ مرتبط با آن است. ردیف‌ها به ترتیب بیشترین
          نمایش مرتب شده‌اند.
        </p>
        {query.isPending && (
          <p role="status">
            <span className="loading loading-spinner loading-xs" /> دریافت
            عبارت‌ها از سرچ کنسول…
          </p>
        )}
        {pairs && (
          <QueryResults
            key={segment}
            pairs={pairs}
            segment={segment}
            projectId={projectId}
            onInspect={onInspect}
          />
        )}
        {query.isError ? (
          <div role="alert" className="text-sm">
            دریافت {pairs ? "ادامهٔ " : ""}عبارت‌ها کامل نشد.{" "}
            <button
              type="button"
              className="btn btn-sm"
              onClick={() =>
                void (query.isFetchNextPageError
                  ? query.fetchNextPage()
                  : query.refetch())
              }
            >
              تلاش دوباره
            </button>
          </div>
        ) : (
          query.hasNextPage && (
            <div className="text-xs leading-6">
              نتایج فعلی کامل نیستند. ردیف‌های کم‌کلیک ممکن است در ادامه باشند.{" "}
              <button
                type="button"
                disabled={query.isFetching}
                className="btn btn-sm"
                onClick={() => void query.fetchNextPage()}
              >
                {query.isFetchingNextPage
                  ? "در حال دریافت…"
                  : "دریافت ادامه از گوگل"}
              </button>
            </div>
          )
        )}
        {queryPatterns[segment] && (
          <details className="text-xs text-base-content/65">
            <summary className="cursor-pointer">الگوی جست‌وجو در گوگل</summary>
            <code
              className="block select-all mt-2 p-2 rounded-lg bg-base-200 break-all"
              dir="ltr"
            >
              {queryPatterns[segment]}
            </code>
          </details>
        )}
      </div>
    </details>
  );
}
