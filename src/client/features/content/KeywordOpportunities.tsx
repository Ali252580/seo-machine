import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { clusterSearchTopic } from "@/shared/contentClusters";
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
    <section className="space-y-3 rounded-xl border border-base-300 bg-base-100 p-4 text-sm">
      <h2 className="font-semibold">
        فرصت‌های محتوا{" "}
        {q.data &&
          "· " + q.data.rows.length.toLocaleString("fa-IR") + " پیشنهاد"}
      </h2>
      <details className="text-xs leading-6 text-base-content/75">
        <summary className="cursor-pointer font-medium">
          رتبه و صفحهٔ هر عبارت چگونه انتخاب شده‌اند؟
        </summary>
        <p className="my-2 leading-6">
          بهترین رتبه از آخرین بررسی هر دستگاه انتخاب می‌شود. آمار ۲۸ روزه مربوط
          به صفحه‌ای است که در نمونهٔ سرچ کنسول بیشترین نمایش را برای آن عبارت
          داشته است. تطبیق موضوعی فقط یک پیشنهاد است. پیدا نشدن صفحه در این
          نمونه به معنی نبودن آن در سایت نیست.
        </p>
      </details>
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
              ["new", "نیازمند بررسی"],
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
                  {r.page && (
                    <p className="text-xs leading-6">
                      <a
                        className="link link-primary"
                        href={r.page}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {clusterSearchTopic(r.page) || new URL(r.page).hostname}
                      </a>{" "}
                      · {r.source}
                    </p>
                  )}
                  <p className="text-xs leading-6">{r.reason}</p>
                  {r.devices.map((rank, i) => (
                    <p key={i} className="text-xs leading-6">
                      ردیاب رتبه ·{" "}
                      {rank.device === "mobile" ? "موبایل" : "دسکتاپ"} ·{" "}
                      {rank.checkedAt &&
                        new Date(rank.checkedAt).toLocaleDateString(
                          "fa-IR",
                        )}{" "}
                      ·{" "}
                      {rank.position === null
                        ? "در نتایج بررسی‌شده پیدا نشد"
                        : rank.position.toLocaleString("fa")}
                    </p>
                  ))}
                  <p className="text-xs leading-6">
                    {r.impressions !== null &&
                      "سرچ کنسول · صفحه با بیشترین نمایش در ۲۸ روز"}
                    {r.impressions !== null &&
                      " · " +
                        r.impressions.toLocaleString("fa-IR") +
                        " نمایش · " +
                        r.clicks?.toLocaleString("fa-IR") +
                        " کلیک"}
                    {r.position !== null &&
                      " · میانگین جایگاه " +
                        r.position.toLocaleString("fa-IR", {
                          maximumFractionDigits: 1,
                        })}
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
                  {r.page ? "بررسی همین صفحه" : "بررسی پوشش موضوع"}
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
    </section>
  );
}
