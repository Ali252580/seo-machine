import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ExternalUrlCell, shortPageLabel } from "@/client/components/table/url";
import { getSearchPagePriorities } from "@/serverFunctions/searchPerformance";
import type {
  SearchPerformanceDateRange,
  SearchPerformanceDevice,
  PageRegexFilter,
} from "@/types/schemas/search-performance";

const fmt = (n: number) =>
  n.toLocaleString("fa-IR", { maximumFractionDigits: 1 });

export function SearchPagePriorities({
  projectId,
  filters,
  onInspect,
}: {
  projectId: string;
  filters: {
    dateRange: SearchPerformanceDateRange;
    country?: string;
    device?: SearchPerformanceDevice;
    pageRegex?: PageRegexFilter;
  };
  onInspect: (url: string) => void;
}) {
  const query = useQuery({
    queryKey: ["searchGa4Priorities", projectId, filters],
    queryFn: () => getSearchPagePriorities({ data: { projectId, ...filters } }),
    staleTime: 10 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
    enabled: !filters.country || filters.country === "irn",
  });
  const result = query.data;
  if (query.isError)
    return (
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={() => void query.refetch()}
      >
        دریافت دوبارهٔ تحلیل آنالیتیکس
      </button>
    );
  if (result?.status === "disconnected")
    return (
      <Link
        className="link link-primary text-sm"
        to="/p/$projectId/settings/integrations"
        params={{ projectId }}
        hash="google-analytics"
      >
        اتصال آنالیتیکس برای اولویت‌بندی صفحات
      </Link>
    );
  if (query.isPending)
    return (
      <p role="status" className="p-3 text-sm">
        در حال بررسی صفحات…
      </p>
    );
  if (result?.status !== "ready")
    return (
      <p role="status" className="p-3 text-sm">
        برای این بازه دادهٔ کافی از آنالیتیکس در دسترس نیست.
      </p>
    );
  return (
    <details open className="rounded-xl border border-base-300 p-3 text-sm">
      <summary className="cursor-pointer font-semibold">
        اولویت بهبود صفحات با سرچ کنسول و آنالیتیکس{" "}
        {result.pages.length > 0 && " · " + fmt(result.pages.length) + " صفحه"}
      </summary>
      <p className="my-2 text-xs leading-6 text-base-content/70">
        میانگین رتبهٔ ۴ تا ۲۰ و حداقل ۳۰ نمایش. اولویت با توجه به نمایش، جایگاه
        و نرخ رویداد کلیدی یا تعامل ورودی‌های ارگانیک گوگل تعیین می‌شود.
        {result.limited && " داده‌ها محدودند."}
      </p>
      {!result.pages.length && (
        <p>با این بازه و فیلترها صفحهٔ واجد شرایط مشترکی پیدا نشد.</p>
      )}
      <ol className="divide-y divide-base-300">
        {result.pages.map((row) => (
          <li key={row.url} className="min-w-0 space-y-2 py-3">
            <ExternalUrlCell value={row.url} />
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
              <span>رتبهٔ میانگین {fmt(row.position)}</span>
              <span>{fmt(row.impressions)} نمایش</span>
              <span>{fmt(row.clicks)} کلیک</span>
              <span>{fmt(row.sessions)} نشست</span>
              <span>تعامل {fmt(row.engagementRate * 100)}٪</span>
              <span>{fmt(row.keyEvents)} رویداد کلیدی</span>
            </div>
            <p className="leading-6">{row.action}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onInspect(row.url)}
              >
                بررسی عبارت‌ها
              </button>
              <Link
                to="/p/$projectId/content"
                params={{ projectId }}
                search={{
                  page: row.url,
                  title: shortPageLabel(row.url),
                  mode: "page",
                  brief: row.action,
                }}
                className="btn btn-sm btn-outline btn-primary"
              >
                بهبود همین صفحه
              </Link>
            </div>
          </li>
        ))}
      </ol>
    </details>
  );
}
