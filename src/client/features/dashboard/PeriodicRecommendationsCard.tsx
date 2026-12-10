import { formatPersianDate } from "@/shared/format";
import { ExternalLink, Sparkles } from "lucide-react";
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
const sourceLabels: Record<string, string> = {
  connected: "داده دریافت شد",
  empty: "داده‌ای ثبت نشده",
  limited: "داده برای مقایسه محدود است",
  unavailable: "موقتاً در دسترس نیست",
  not_connected: "متصل نشده",
  not_configured: "تنظیم نشده",
};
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
  const items = [...(data?.items ?? [])].sort((a, b) => {
    const first = a.plan?.planning?.priority;
    const second = b.plan?.planning?.priority;
    return (
      (first ? priorityOrder[first] : 3) - (second ? priorityOrder[second] : 3)
    );
  });
  return (
    <section
      id="seo-proposals"
      className="min-w-0 scroll-mt-6 space-y-6"
      dir="rtl"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">پیشنهادهای بهبود</h2>
          {data?.updatedAt && (
            <p className="mt-1 text-xs text-base-content/70">
              آخرین نتیجهٔ ثبت‌شده ·{" "}
              {formatPersianDate(data.updatedAt, {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </p>
          )}
        </div>
        <button
          className="btn btn-primary btn-sm"
          type="button"
          disabled={refresh.isPending || data?.status === "running"}
          onClick={() => refresh.mutate()}
        >
          {refresh.isPending || data?.status === "running"
            ? "در حال بررسی…"
            : "بررسی اکنون"}
        </button>
      </div>
      {query.isPending && <div className="skeleton mt-4 h-20" />}
      {refresh.data?.started === false &&
        !refresh.isPending &&
        data?.status !== "running" && (
          <p
            role="status"
            className="rounded-lg bg-base-200 p-3 text-sm leading-7"
          >
            بررسی تازه شروع نشد. بین درخواست‌های بررسی این پروژه دست‌کم یک ساعت
            فاصله لازم است.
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
          <details className="rounded-lg border border-base-300 p-3">
            <summary className="cursor-pointer text-sm font-medium">
              وضعیت منابع داده
            </summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {(
                [
                  ["سرچ کنسول", data.sources.gsc],
                  ["گوگل آنالیتیکس", data.sources.ga4],
                  ["رتبهٔ کلمات", data.sources.rank],
                ] as const
              ).map(([label, status]) => (
                <div
                  key={label}
                  className="rounded-lg border border-base-300 bg-base-100 px-4 py-3"
                >
                  <p className="text-sm font-medium">{label}</p>
                  {label === "گوگل آنالیتیکس" && (
                    <p className="mt-1 text-xs text-base-content/60">
                      نشست و نرخ رویداد کلیدی صفحات فرود ارگانیک در دو دورهٔ ۲۸
                      روزه
                    </p>
                  )}
                  <p
                    className={`mt-2 text-xs ${status === "connected" && data.updatedAt ? "text-success" : "text-base-content/60"}`}
                  >
                    {data.updatedAt
                      ? (sourceLabels[status] ?? status)
                      : "هنوز بررسی نشده"}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-4 text-sm">
              <Link
                to="/p/$projectId/settings/integrations"
                params={{ projectId }}
                className="link"
              >
                اتصال گوگل
              </Link>
              <Link
                to="/p/$projectId/rank-tracking"
                params={{ projectId }}
                className="link"
              >
                ردیابی رتبه
              </Link>
            </div>
          </details>
          {data.status === "error" && (
            <p role="alert" className="alert alert-warning text-sm">
              آخرین بررسی کامل نشد. پیشنهادهای قبلی ممکن است همچنان نمایش داده
              شوند.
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
                    : "«بررسی اکنون» را بزنید یا زمان‌بندی را برای بررسی‌های بعدی فعال کنید."}
                </p>
              </div>
            )
          ) : (
            <ol className="space-y-4">
              {items.map((item) => {
                const page = recommendationPage(item.page, item.pageTitle);
                return (
                  <li
                    key={item.id}
                    className="min-w-0 overflow-hidden rounded-xl border border-base-300 bg-base-100"
                  >
                    <div className="border-b border-base-200 px-4 py-4 sm:px-6">
                      <div className="flex items-center gap-2 text-xs text-primary">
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
                      <h3 className="mt-2 text-lg font-semibold leading-8">
                        {item.title}
                      </h3>
                      <p className="mt-2 max-w-3xl text-sm leading-7 text-base-content/75">
                        {item.action}
                      </p>
                      {page && (
                        <div className="mt-4 flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <p className="text-xs text-base-content/50">
                              {page.hasTitle
                                ? "عنوان ثبت‌شدهٔ صفحه"
                                : "نام صفحه از نشانی · عنوان ثبت نشده"}
                            </p>
                            <p
                              className="mt-1 line-clamp-2 break-words text-sm font-medium leading-7"
                              title={page.title}
                            >
                              {page.title}
                            </p>
                          </div>
                          <a
                            href={page.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={page.href}
                            className="inline-flex max-w-full shrink-0 items-center gap-2 self-start rounded-md border border-base-300 px-3 py-2 text-sm text-primary hover:bg-base-200 sm:max-w-64"
                            aria-label={`مشاهدهٔ صفحه: ${page.title}`}
                          >
                            <span dir="ltr" className="truncate">
                              {page.host}
                            </span>
                            <ExternalLink
                              className="size-4 shrink-0"
                              aria-hidden="true"
                            />
                          </a>
                        </div>
                      )}
                      {page && item.plan?.decision !== "keep" && (
                        <Link
                          to="/p/$projectId/content"
                          params={{ projectId }}
                          search={{
                            page: page.href,
                            title: page.hasTitle ? page.title : "",
                          }}
                          className="btn btn-outline btn-sm mt-4"
                        >
                          {item.plan?.decision === "investigate"
                            ? "بررسی شواهد صفحه با SAM"
                            : "آماده‌کردن پیش‌نویس بهبود"}
                        </Link>
                      )}
                    </div>
                    <div className="space-y-4 px-4 py-4 sm:px-6">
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
                      <details className="rounded-lg bg-base-200/60 p-4">
                        <summary className="cursor-pointer text-sm font-medium">
                          چرا این پیشنهاد؟
                        </summary>
                        <ul className="mt-2 space-y-2 text-sm leading-7 text-base-content/70">
                          {item.evidence.split("؛").map((part, index) => (
                            <li key={index}>{part.trim()}</li>
                          ))}
                        </ul>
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
