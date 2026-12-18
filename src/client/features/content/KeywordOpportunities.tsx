import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { getKeywordOpportunities } from "@/serverFunctions/contentResearch";
import { contentTopicSearch } from "./contentWorkspaceData";

export function KeywordOpportunities({ projectId }: { projectId: string }) {
  const [filter, setFilter] = useState("all");
  const q = useQuery({
    queryKey: ["keywordOpportunities", projectId],
    queryFn: () => getKeywordOpportunities({ data: { projectId } }),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const rows = (q.data?.rows ?? []).filter(
    (r) =>
      filter === "all" ||
      (filter === "page" ? r.page : filter === "new" ? !r.page : r.saved),
  );
  return (
    <details className="rounded-xl border border-base-300 bg-base-100 p-4 text-sm">
      <summary className="cursor-pointer font-semibold">
        فرصت‌های محتوا{" "}
        {q.data &&
          "· " + q.data.rows.length.toLocaleString("fa-IR") + " پیشنهاد"}
      </summary>
      <p className="my-2 leading-6">
        بر اساس کلمات ذخیره‌شده، آخرین رتبه‌ها و نمونهٔ ۲۸ روزهٔ سرچ کنسول. ممکن
        است صفحه‌ای خارج از نمونه وجود داشته باشد.
      </p>
      {q.isPending ? (
        <span role="status">بررسی داده‌های پروژه…</span>
      ) : q.isError ? (
        <button className="btn btn-sm" onClick={() => void q.refetch()}>
          دریافت دوباره
        </button>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {[
              ["all", "همه"],
              ["page", "بهبود صفحه"],
              ["new", "بدون صفحهٔ شناسایی‌شده"],
              ["saved", "ذخیره‌شده"],
            ].map(([value, label]) => (
              <button
                key={value}
                className={
                  "btn btn-xs " +
                  (filter === value ? "btn-primary" : "btn-outline")
                }
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="max-h-96 divide-y divide-base-300 overflow-auto">
            {rows.map((r) => (
              <div
                key={r.keyword}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <div className="min-w-0 break-words">
                  <strong>{r.keyword}</strong>
                  <p className="text-xs leading-6">
                    {r.reason}
                    {r.impressions !== null &&
                      " · " +
                        r.impressions.toLocaleString("fa-IR") +
                        " نمایش · " +
                        r.clicks?.toLocaleString("fa-IR") +
                        " کلیک"}
                    {r.rank?.position &&
                      " · رتبهٔ " +
                        (r.rank.device === "mobile" ? "موبایل " : "دسکتاپ ") +
                        r.rank.position.toLocaleString("fa-IR")}
                  </p>
                </div>
                <Link
                  className="btn btn-sm btn-outline"
                  to="/p/$projectId/content"
                  params={{ projectId }}
                  search={{
                    ...contentTopicSearch(r.keyword, r.page),
                    brief: r.reason,
                  }}
                >
                  {r.page ? "بهبود همین صفحه" : "بررسی موضوع تازه"}
                </Link>
              </div>
            ))}
            {!rows.length && (
              <p className="py-3">
                پیشنهادی با این شرایط پیدا نشد.{" "}
                <Link
                  className="link"
                  to="/p/$projectId/keywords"
                  params={{ projectId }}
                >
                  تحقیق کلمهٔ کلیدی
                </Link>
              </p>
            )}
          </div>
        </>
      )}
    </details>
  );
}
