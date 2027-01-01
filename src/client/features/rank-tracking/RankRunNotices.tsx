import type { UseQueryResult } from "@tanstack/react-query";
import type { getRankProviderSetup } from "@/serverFunctions/rank-tracking";
import type { useRankRunPolling } from "./useRankRunPolling";
import type { RankTrackingConfig } from "@/types/schemas/rank-tracking";
import { Link } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import {
  IRAN_GOOGLE_CHALLENGE_MESSAGE,
  RANK_PROVIDER_PAYMENT_MESSAGE,
  isRankProviderPaymentMessage,
  rankRunFailureMessage,
} from "@/shared/rank-tracking";
export function RankRunNotices({
  config,
  projectId,
  runQuery,
  providerSetup,
  isRunning,
}: {
  config: RankTrackingConfig;
  projectId: string;
  runQuery: ReturnType<typeof useRankRunPolling>;
  providerSetup: UseQueryResult<
    Awaited<ReturnType<typeof getRankProviderSetup>>
  >;
  isRunning: boolean;
}) {
  const latestRun = runQuery.data;
  const blockedByGoogle =
    latestRun?.errorMessage === IRAN_GOOGLE_CHALLENGE_MESSAGE;
  const providerPaymentIssue = isRankProviderPaymentMessage(
    latestRun?.errorMessage,
  );
  return (
    <>
      {" "}
      {latestRun?.coverage && (
        <p className="text-sm" role="status">
          پوشش معتبر کلمه و دستگاه <bdi dir="ltr">{latestRun.coverage}</bdi>
        </p>
      )}
      {config.lastSkipReason === "insufficient_credits" && (
        <div className="alert alert-warning text-sm py-2">
          <AlertTriangle className="size-4" />
          <span>
            آخرین بررسی زمان‌بندی‌شده به‌دلیل اعتبار ناکافی انجام نشد. برای
            ادامه ردیابی خودکار، شارژ اکانت را افزایش دهید.
          </span>
        </div>
      )}
      {latestRun?.maybeStale && (
        <div className="alert alert-warning text-sm py-2">
          <AlertTriangle className="size-4" />
          <span>مهلت بررسی تمام شد. «بررسی رتبه‌ها» را دوباره بزنید.</span>
        </div>
      )}
      {runQuery.isError && (
        <div role="alert" className="alert alert-warning text-sm">
          <span>وضعیت آخرین بررسی دریافت نشد.</span>
          <button
            type="button"
            className="btn btn-sm"
            disabled={runQuery.isFetching}
            onClick={() => void runQuery.refetch()}
          >
            دریافت دوبارهٔ وضعیت
          </button>
        </div>
      )}
      {providerSetup.data?.configured === false && (
        <div role="alert" className="alert alert-warning text-sm">
          <div>
            <p className="font-semibold">
              اتصال سرویس ردیابی رتبه تنظیم نشده است
            </p>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            disabled={providerSetup.isFetching}
            onClick={() => void providerSetup.refetch()}
          >
            بررسی دوبارهٔ تنظیمات
          </button>
        </div>
      )}
      {blockedByGoogle && !isRunning && (
        <div className="alert alert-warning text-sm py-2" role="status">
          <AlertTriangle className="size-4" aria-hidden="true" />
          <div>
            <p>{IRAN_GOOGLE_CHALLENGE_MESSAGE}</p>
            <Link
              to="/p/$projectId/search-performance"
              params={{ projectId }}
              className="link link-hover"
            >
              مشاهدهٔ میانگین جایگاه در سرچ کنسول
            </Link>
          </div>
        </div>
      )}
      {providerPaymentIssue && !isRunning && (
        <div role="alert" className="alert alert-warning text-sm">
          <AlertTriangle className="size-4" aria-hidden="true" />
          <div className="space-y-1">
            <p>{RANK_PROVIDER_PAYMENT_MESSAGE}</p>
            <Link
              to="/p/$projectId/search-performance"
              params={{ projectId }}
              className="link"
            >
              مشاهدهٔ میانگین جایگاه در سرچ کنسول
            </Link>
          </div>
        </div>
      )}
      {!isRunning &&
        !blockedByGoogle &&
        !providerPaymentIssue &&
        (latestRun?.status === "partial" ||
          latestRun?.status === "failed" ||
          (latestRun?.status === "completed" && latestRun.errorMessage)) && (
          <div
            role={latestRun.status === "failed" ? "alert" : "status"}
            className={
              latestRun.status === "failed"
                ? "alert alert-error py-2 text-sm"
                : "alert alert-warning py-2 text-sm"
            }
          >
            <AlertTriangle className="size-4" aria-hidden="true" />
            <span>
              <span className="font-medium">
                {latestRun.status === "failed"
                  ? "آخرین بررسی ناموفق بود."
                  : "بررسی ناقص بود. نتیجه‌های دریافتی ذخیره شدند."}
              </span>{" "}
              {rankRunFailureMessage(latestRun.errorMessage)}
            </span>
          </div>
        )}
    </>
  );
}
