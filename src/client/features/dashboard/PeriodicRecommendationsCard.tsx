import {
  ReportHeading,
  panel,
  disclosure,
  ReportEmpty,
} from "../projects/AutomationUI";
import {
  RecommendationEvidence,
  suggestionTitle,
} from "../projects/RecommendationEvidence";
import { useState } from "react";
import { filters, groupFor } from "../projects/reportDownload";
import { DecisionActions } from "../projects/DecisionActions";
import { ExternalUrlCell } from "@/client/components/table/url";
import { keys, sort } from "remeda";
import { RecommendationSources } from "./RecommendationSources";
import { formatPersianDate } from "@/shared/format";
import { Sparkles } from "lucide-react";
import type { PeriodicRecommendations } from "@/server/features/sam/periodicRecommendations";
import { Link } from "@tanstack/react-router";
import { recommendationPage } from "./recommendationPage";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getDashboardRecommendations,
  refreshDashboardRecommendations,
} from "@/serverFunctions/dashboard";

function ActionPlanning({
  planning,
}: {
  planning: NonNullable<
    NonNullable<PeriodicRecommendations["items"][number]["plan"]>["planning"]
  >;
}) {
  return (
    <div className="space-y-3 rounded-lg bg-base-200/60 p-4">
      <div className="flex flex-wrap gap-2 text-sm">
        <span className="badge badge-outline">
          اولویت پیشنهادی:{" "}
          {
            {
              high: "بالا",
              medium: "متوسط",
              low: "پایین",
            }[planning.priority]
          }
        </span>
        <span className="badge badge-outline">
          تلاش تخمینی:{" "}
          {
            {
              small: "کم",
              medium: "متوسط",
              large: "زیاد",
            }[planning.effort]
          }
        </span>
      </div>
      <p className="text-sm leading-7">
        <strong>دلیل اولویت: </strong>
        {planning.priorityReason}
      </p>
      {planning.dependencies.length > 0 && (
        <div>
          <h4 className="text-sm font-medium">پیش‌نیازهای اقدام</h4>
          <ul className="mt-2 list-inside list-disc space-y-1 text-sm leading-7">
            {planning.dependencies.map((dependency, index) => (
              <li key={index}>{dependency}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-sm leading-7">
        زمان پیشنهادی سنجش: {planning.reviewAfterDays.toLocaleString("fa-IR")}{" "}
        روز پس از اجرای اقدام توسط شما؛ این زمان یادآور زمان‌بندی‌شده نیست.
      </p>
    </div>
  );
}
const priorityOrder = { high: 0, medium: 1, low: 2 };

export function PeriodicRecommendationsCard({
  projectId,
}: {
  projectId: string;
}) {
  const client = useQueryClient();
  const key = ["dashboardRecommendations", projectId];
  const query = useQuery({
    queryKey: key,
    queryFn: () => getDashboardRecommendations({ data: { projectId } }),
    // Poll stored results only; rerunning the analysis can consume credits.
    refetchInterval: (result) =>
      result.state.data?.status === "running" ? 5000 : false,
  });
  const refresh = useMutation({
    mutationFn: () => refreshDashboardRecommendations({ data: { projectId } }),
    onSuccess: ({ snapshot }) => {
      client.setQueryData(key, snapshot);
      void client.invalidateQueries({ queryKey: key });
    },
  });
  const data = query.data;
  const [filter, setFilter] = useState<keyof typeof filters>("all");
  const items = sort(data?.items ?? [], (a, b) => {
    if (Boolean(a.auditId) !== Boolean(b.auditId)) return a.auditId ? -1 : 1;
    const first = a.plan?.planning?.priority;
    const second = b.plan?.planning?.priority;
    return (
      (first ? priorityOrder[first] : 3) - (second ? priorityOrder[second] : 3)
    );
  });
  const shown = items.filter(
    (i) => filter === "all" || groupFor(i, data?.updatedAt) === filter,
  );
  return (
    <section id="seo-proposals" className="min-w-0 space-y-4" dir="rtl">
      <div className={panel}>
        <ReportHeading
          title="پیشنهادهای بهبود"
          detail={
            data?.updatedAt ? (
              <>
                آخرین نتیجه ·{" "}
                {formatPersianDate(data.updatedAt, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </>
            ) : undefined
          }
        >
          <button
            className="btn btn-primary min-h-11 w-full sm:w-auto"
            type="button"
            disabled={refresh.isPending || data?.status === "running"}
            onClick={() => {
              if (
                window.confirm(
                  "بررسی تازه ممکن است از شارژ اکانت کم کند. ادامه می‌دهید؟",
                )
              )
                refresh.mutate();
            }}
          >
            {refresh.isPending || data?.status === "running"
              ? "در حال بررسی…"
              : "بررسی اکنون"}
          </button>
        </ReportHeading>
        {query.isPending && <div className="skeleton mt-4 h-20" />}
        {refresh.data?.started === false &&
          !refresh.isPending &&
          data?.status !== "running" && (
            <p
              role="status"
              className="rounded-lg bg-base-200 p-3 text-sm leading-7"
            >
              بررسی تازه شروع نشد. بین دو بررسی یک ساعت فاصله لازم است.
            </p>
          )}
        {(query.isError || refresh.isError) && (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-center gap-3 text-sm text-error"
          >
            <p>
              {query.isError
                ? "دریافت پیشنهادها انجام نشد."
                : "پاسخ بررسی دریافت نشد؛ ابتدا وضعیت نتیجه را دوباره دریافت کنید."}
            </p>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={query.isFetching}
              onClick={async () => {
                const result = await query.refetch();
                if (!result.isError) refresh.reset();
              }}
            >
              {query.isFetching ? "در حال دریافت…" : "دریافت دوبارهٔ نتیجه"}
            </button>
          </div>
        )}
        {data && (
          <>
            <RecommendationSources data={data} projectId={projectId} />
            {data.status === "error" && (
              <p role="alert" className="alert alert-warning text-sm">
                بررسی کامل نشد. ممکن است پیشنهادهای قبلی را ببینید.
              </p>
            )}
            {data.status === "running" && (
              <p role="status" className="text-sm">
                بررسی پروژه در حال انجام است.
              </p>
            )}
            {data.status === "ready" &&
              data.workflow?.analysis === "unavailable" && (
                <p className="text-sm leading-7 text-base-content/75">
                  {data.workflow.message}
                </p>
              )}
            {items.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <label className="flex flex-wrap items-center gap-2 text-sm w-full sm:w-auto">
                  وضعیت پیشنهاد
                  <select
                    className="select w-full sm:w-auto min-h-11"
                    value={filter}
                    onChange={(e) => {
                      const value = keys(filters).find(
                        (k) => k === e.target.value,
                      );
                      if (value) setFilter(value);
                    }}
                  >
                    {Object.entries(filters).map(([option, label]) => (
                      <option key={option} value={option}>
                        {label} (
                        {items
                          .filter(
                            (i) =>
                              option === "all" ||
                              groupFor(i, data.updatedAt) === option,
                          )
                          .length.toLocaleString("fa")}
                        )
                      </option>
                    ))}
                  </select>
                </label>
                <span className="text-sm text-base-content/75" role="status">
                  {shown.length.toLocaleString("fa")} از{" "}
                  {items.length.toLocaleString("fa")} پیشنهاد
                </span>
              </div>
            )}
          </>
        )}
      </div>
      {data && (
        <>
          {items.length > 0 && !shown.length && (
            <ReportEmpty>پیشنهادی با این وضعیت ثبت نشده است.</ReportEmpty>
          )}
          {items.length === 0 ? (
            data.status === "no_data" && (
              <div className="rounded-box border border-dashed border-base-300 p-4 text-sm leading-7">
                <p className="font-semibold">
                  {data.updatedAt
                    ? "این بررسی پیشنهادی پیدا نکرد"
                    : "هنوز نتیجه‌ای ثبت نشده است"}
                </p>
                <p>
                  {data.updatedAt
                    ? "برای دیدن منابع بررسی‌شده، وضعیت منابع داده را باز کنید."
                    : "«بررسی اکنون» یا زمان‌بندی را انتخاب کنید."}
                </p>
              </div>
            )
          ) : (
            <ol className="space-y-4">
              {shown.map((item) => {
                const page = recommendationPage(item.page, item.pageTitle);
                return (
                  <li
                    key={item.id}
                    className="min-w-0 rounded-2xl border border-base-300 bg-base-100"
                  >
                    <div className="border-b border-base-200 p-3 sm:p-5">
                      <div className="flex flex-wrap items-center gap-2 text-sm text-base-content/75">
                        <span className="badge badge-soft badge-primary">
                          {filters[groupFor(item, data.updatedAt)]}
                        </span>
                        <Sparkles
                          className="size-4 shrink-0"
                          aria-hidden="true"
                        />
                        {item.skill === "seo-audit"
                          ? "ممیزی سئو"
                          : item.skill === "keyword-research"
                            ? "تحقیق کلمات کلیدی"
                            : "راهنمای سئو"}
                      </div>
                      <h3 className="mt-2 text-base sm:text-lg font-bold leading-8">
                        {suggestionTitle(item).primary}
                      </h3>
                      <p className="mt-2 max-w-3xl text-sm leading-7 text-base-content/75">
                        {item.validity === "obsolete"
                          ? "بایگانی · این شاهد دیگر در ممیزی مبنا معتبر نیست. رفع مشکل تأیید نشده است."
                          : item.validity === "needs_recheck"
                            ? "نیازمند بازآزمایی · شواهد فعلی برای اقدام کافی نیست. پیشنهاد قبلی فقط برای مطالعه است."
                            : item.action}
                      </p>
                      {page && (
                        <div className="mt-4">
                          <ExternalUrlCell
                            wrap
                            value={page.href}
                            label={suggestionTitle(item).pageTitle}
                            className="inline-flex items-center gap-1.5 text-sm font-medium leading-7 text-primary hover:underline"
                          />
                        </div>
                      )}
                      {item.auditId && (
                        <Link
                          to="/p/$projectId/audit"
                          params={{ projectId }}
                          search={{ auditId: item.auditId, tab: "issues" }}
                          className="btn btn-outline btn-sm mt-4"
                        >
                          بررسی در گزارش ممیزی
                        </Link>
                      )}
                      {page &&
                        item.snapshot &&
                        data.status === "ready" &&
                        groupFor(item, data.updatedAt) !== "archive" &&
                        item.plan?.decision !== "keep" && (
                          <DecisionActions
                            projectId={projectId}
                            id={item.id}
                            snapshot={item.snapshot}
                            technical={!!item.auditId}
                            revision={item.revision}
                            decision={item.decision}
                          />
                        )}
                    </div>
                    <div className="space-y-3 p-3 sm:p-5">
                      {item.plan && (
                        <div className="space-y-3 rounded-lg border border-primary/20 p-4">
                          <h3 className="font-semibold">
                            {item.plan.decision === "improve"
                              ? "برنامهٔ بهبود صفحه"
                              : item.plan.decision === "keep"
                                ? "حفظ صفحه و پایش نتیجه"
                                : "بررسی تکمیلی پیش از تغییر"}
                          </h3>
                          <p className="text-sm leading-7">
                            {item.plan.rationale}
                          </p>
                          {item.plan.planning && (
                            <ActionPlanning planning={item.plan.planning} />
                          )}
                          <details>
                            <summary className="cursor-pointer text-sm font-medium text-primary">
                              مراحل اجرا، ساختار محتوا و سنجش نتیجه
                            </summary>
                            <ol className="mt-3 list-inside list-decimal space-y-2 text-sm leading-7">
                              {item.plan.steps.map((step, index) => (
                                <li key={index}>{step}</li>
                              ))}
                            </ol>
                            {item.plan.suggestedTitle && (
                              <p className="text-sm leading-7">
                                <strong>عنوان پیشنهادی: </strong>
                                {item.plan.suggestedTitle}
                              </p>
                            )}
                            {item.plan.outline.length > 0 && (
                              <div>
                                <h4 className="text-sm font-medium">
                                  ساختار پیشنهادی محتوا
                                </h4>
                                <ul className="mt-2 list-inside list-disc text-sm leading-7">
                                  {item.plan.outline.map((heading, index) => (
                                    <li key={index}>{heading}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            <p className="text-sm leading-7">
                              <strong>سنجش نتیجه: </strong>
                              {item.plan.successMeasure}
                            </p>
                          </details>
                        </div>
                      )}
                      <details className={disclosure}>
                        <summary className="cursor-pointer text-sm font-medium">
                          چرا این پیشنهاد؟
                        </summary>
                        <div className="mt-2">
                          <RecommendationEvidence text={item.evidence} />
                        </div>
                      </details>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </>
      )}
    </section>
  );
}
