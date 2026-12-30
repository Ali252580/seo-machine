import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ExternalUrlCell } from "@/client/components/table/url";
import {
  ReportHeading,
  ReportEmpty,
  ReportFilters,
  disclosure,
  panel,
} from "../projects/AutomationUI";
import { useState } from "react";
import { getKeywordOpportunities } from "@/serverFunctions/contentResearch";
import { TopicTarget } from "./TopicTarget";

export function KeywordOpportunities({ projectId }: { projectId: string }) {
  const [filter, setFilter] = useState("all");
  const q = useQuery({
    queryKey: ["keywordOpportunities", projectId],
    queryFn: () => getKeywordOpportunities({ data: { projectId } }),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const [limit, setLimit] = useState(10);
  const all = q.data?.rows ?? [];
  const rows = all.filter(
    (r) =>
      filter === "all" ||
      (filter === "page" ? r.page : filter === "new" ? !r.page : r.saved),
  );
  return (
    <section id="opportunities" className="space-y-3">
      <div className={panel}>
        <ReportHeading
          title="فرصت‌های محتوا"
          detail="عبارت‌های مناسب برای بهبود صفحه یا بررسی پوشش موضوع"
        />
        <details className={disclosure}>
          <summary>رتبه و صفحهٔ هر عبارت چگونه انتخاب شده‌اند؟</summary>
          <p className="my-2 leading-6">
            بهترین رتبه از آخرین بررسی هر دستگاه انتخاب می‌شود. آمار ۲۸ روزه
            مربوط به صفحه‌ای است که در نمونهٔ سرچ کنسول بیشترین نمایش را برای آن
            عبارت داشته است. تطبیق موضوعی فقط یک پیشنهاد است. پیدا نشدن صفحه در
            این نمونه به معنی نبودن آن در سایت نیست.
          </p>
        </details>
        {!!all.length && (
          <ReportFilters
            name="نوع فرصت"
            value={filter}
            onChange={(key) => {
              setFilter(key);
              setLimit(10);
            }}
            options={[
              ["all", "همه", all.length],
              ["page", "بهبود صفحه", all.filter((r) => r.page).length],
              ["new", "نیازمند بررسی", all.filter((r) => !r.page).length],
              ["saved", "ذخیره‌شده", all.filter((r) => r.saved).length],
            ]}
          />
        )}
      </div>
      {q.isPending ? (
        <ReportEmpty>در حال بررسی داده‌های پروژه…</ReportEmpty>
      ) : q.isError ? (
        <div role="alert" className={panel}>
          دریافت فرصت‌ها انجام نشد.{" "}
          <button className="btn btn-sm" onClick={() => void q.refetch()}>
            دریافت دوباره
          </button>
        </div>
      ) : (
        <>
          <div className={panel + " divide-y divide-base-300"}>
            {rows.slice(0, limit).map((r) => (
              <article
                key={r.keyword}
                className="grid gap-3 pb-4 last:pb-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start [&>button]:min-h-11"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap gap-2 items-center">
                    <h3 className="text-base font-bold">
                      <bdi>{r.keyword}</bdi>
                    </h3>
                    {r.saved && (
                      <span className="badge badge-soft badge-primary">
                        ذخیره‌شده
                      </span>
                    )}
                  </div>
                  {r.page && (
                    <div className="flex flex-wrap items-center gap-x-2">
                      <ExternalUrlCell
                        value={r.page}
                        wrap
                        className="inline-flex items-center gap-1.5 text-primary hover:underline"
                      />
                      <span className="text-xs text-base-content/70">
                        {r.source}
                      </span>
                    </div>
                  )}
                  <p className="text-base-content/80">{r.reason}</p>
                  {r.impressions !== null && (
                    <div className="flex flex-wrap gap-x-4 tabular-nums text-sm">
                      <span className="text-base-content/75">
                        سرچ کنسول · ۲۸ روز
                      </span>
                      <span>
                        <strong>{r.impressions.toLocaleString("fa")}</strong>{" "}
                        نمایش
                      </span>
                      {r.clicks != null && (
                        <span>
                          <strong>{r.clicks.toLocaleString("fa")}</strong> کلیک
                        </span>
                      )}
                      {r.position !== null && (
                        <span>
                          میانگین رتبه{" "}
                          <strong>
                            {r.position.toLocaleString("fa", {
                              maximumFractionDigits: 1,
                            })}
                          </strong>
                        </span>
                      )}
                    </div>
                  )}
                  {r.devices.length > 0 && (
                    <details className={disclosure}>
                      <summary>رتبه به تفکیک دستگاه</summary>
                      {r.devices.map((rank, i) => (
                        <div
                          key={i}
                          className="flex flex-wrap gap-x-4 justify-between border-t border-base-300 py-1"
                        >
                          <span>
                            {rank.device === "mobile" ? "موبایل" : "دسکتاپ"}
                          </span>
                          <span>
                            {rank.checkedAt &&
                              new Date(rank.checkedAt).toLocaleDateString(
                                "fa-IR",
                              )}
                          </span>
                          <strong>
                            {rank.position === null
                              ? "در نتایج بررسی‌شده پیدا نشد"
                              : "رتبهٔ " + rank.position.toLocaleString("fa")}
                          </strong>
                        </div>
                      ))}
                    </details>
                  )}
                </div>
                <TopicTarget
                  projectId={projectId}
                  keyword={r.keyword}
                  keywordId={r.keywordId}
                  target={r.target}
                  reason={r.reason}
                />
              </article>
            ))}
            {limit < rows.length && (
              <button
                className="btn btn-soft btn-primary min-h-11 w-full"
                type="button"
                onClick={() => setLimit(limit + 10)}
              >
                نمایش بیشتر · {(rows.length - limit).toLocaleString("fa")} مورد
                باقی‌مانده
              </button>
            )}
            {!rows.length && (
              <ReportEmpty>
                پیشنهادی با این شرایط پیدا نشد.{" "}
                <Link
                  className="link"
                  to="/p/$projectId/keywords"
                  params={{ projectId }}
                >
                  تحقیق کلمهٔ کلیدی
                </Link>
              </ReportEmpty>
            )}
          </div>
        </>
      )}
    </section>
  );
}
