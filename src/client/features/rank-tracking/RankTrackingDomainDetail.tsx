import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getLatestRankResults,
  getRankPositionMatrix,
  estimateRankCheckCost,
  getRankProviderSetup,
  testIranRankConnection,
  testDataforseoRankConnection,
} from "@/serverFunctions/rank-tracking";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { useBillingAccount } from "@/client/features/billing/useBillingAccount";
import { isHostedClientAuthMode } from "@/lib/auth-mode";
import { captureClientEvent } from "@/client/lib/posthog";
import {
  IRAN_GOOGLE_CHALLENGE_MESSAGE,
  RANK_PROVIDER_PAYMENT_MESSAGE,
  isRankProviderPaymentMessage,
  rankRunFailureMessage,
} from "@/shared/rank-tracking";
import { FreePlanAlert } from "./FreePlanAlert";
import { RankTrackingDetailHeader } from "./RankTrackingDetailHeader";
import { RankTrackingOverview } from "./RankTrackingOverview";
import { RankTrackingTable } from "./RankTrackingTable";
import {
  countMatrixRuns,
  RankTrackingHistoryMatrix,
} from "./RankTrackingHistoryMatrix";
import { RankTrackingTableToolbar } from "./RankTrackingTableToolbar";
import {
  exportRankTrackingCsv,
  exportRankTrackingToSheets,
} from "./RankTrackingTableParts";
import type {
  RankTrackingConfig,
  ComparePeriod,
} from "@/types/schemas/rank-tracking";
import { AddKeywordsPanel } from "./AddKeywordsPanel";
import {
  FilterPanel,
  applyFilters,
  countActiveFilters,
  EMPTY_FILTERS,
  type Filters,
} from "./RankTrackingFilters";
import { CheckConfirmModal } from "./CheckConfirmModal";
import { useMetricsRefresh } from "./useMetricsRefresh";
import { useRankCheckTrigger } from "./useRankCheckTrigger";
import { useRankRunPolling } from "./useRankRunPolling";

function deviceVisibility(
  devices: RankTrackingConfig["devices"],
  activeDevice: "desktop" | "mobile",
): { showDesktop: boolean; showMobile: boolean } {
  if (devices === "both") {
    return {
      showDesktop: activeDevice === "desktop",
      showMobile: activeDevice === "mobile",
    };
  }
  return {
    showDesktop: devices !== "mobile",
    showMobile: devices !== "desktop",
  };
}

export function RankTrackingDomainDetail({
  config,
  projectId,
  onBack,
  onEdit,
}: {
  config: RankTrackingConfig;
  projectId: string;
  onBack: () => void;
  onEdit: () => void;
}) {
  const account = useBillingAccount();
  const isFreePlan =
    isHostedClientAuthMode() && account.data?.isPaying === false;

  const queryClient = useQueryClient();
  const [showAddKeywords, setShowAddKeywords] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [comparePeriod, setComparePeriod] = useState<ComparePeriod>(
    config.scheduleInterval === "daily"
      ? "1d"
      : config.scheduleInterval === "monthly"
        ? "30d"
        : "7d",
  );
  const [activeDevice, setActiveDevice] = useState<"desktop" | "mobile">(
    config.devices === "mobile" ? "mobile" : "desktop",
  );
  const [viewMode, setViewMode] = useState<"table" | "history">("table");

  const {
    data: resultsData,
    isLoading: resultsLoading,
    isError: resultsError,
    refetch: retryResults,
  } = useQuery({
    queryKey: ["rankTrackingResults", projectId, config.id, comparePeriod],
    queryFn: () =>
      getLatestRankResults({
        data: { projectId, configId: config.id, comparePeriod },
      }),
  });

  const runQuery = useRankRunPolling(projectId, config.id);
  const latestRun = runQuery.data;
  const health = useMutation({
    mutationFn: () =>
      testIranRankConnection({ data: { projectId, configId: config.id } }),
  });
  const dataforseoHealth = useMutation({
    mutationFn: () =>
      testDataforseoRankConnection({
        data: { projectId, configId: config.id },
      }),
  });
  const providerSetup = useQuery({
    queryKey: ["rankProviderSetup", projectId, config.id, config.locationCode],
    queryFn: () =>
      getRankProviderSetup({ data: { projectId, configId: config.id } }),
  });

  // Also feeds the History toggle: the matrix view only earns its tab once
  // there are two checks to compare.
  const { data: matrixCells, isLoading: matrixLoading } = useQuery({
    queryKey: ["rankPositionMatrix", projectId, config.id, activeDevice],
    queryFn: () =>
      getRankPositionMatrix({
        data: { projectId, configId: config.id, device: activeDevice },
      }),
  });
  const historyAvailable = countMatrixRuns(matrixCells ?? []) >= 2;

  const { data: costEstimate } = useQuery({
    queryKey: ["rankTrackingCostEstimate", projectId, config.id],
    queryFn: () =>
      estimateRankCheckCost({ data: { projectId, configId: config.id } }),
  });

  const [pendingCheck, setPendingCheck] = useState<{
    count: number;
    keywordIds?: string[];
  } | null>(null);

  const handleKeywordsAdded = () => {
    void queryClient.invalidateQueries({
      queryKey: ["rankTrackingCostEstimate", projectId, config.id],
    });
    void queryClient.invalidateQueries({
      queryKey: ["rankTrackingResults", projectId, config.id],
    });
    void queryClient.invalidateQueries({
      queryKey: ["rankTrackingLatestRun", projectId, config.id],
    });
    setShowAddKeywords(false);
    captureClientEvent("rank_tracking:keywords_add");
  };

  const isRunning =
    (latestRun?.status === "pending" || latestRun?.status === "running") &&
    !latestRun?.maybeStale;
  const blockedByGoogle =
    latestRun?.errorMessage === IRAN_GOOGLE_CHALLENGE_MESSAGE;
  const providerPaymentIssue = isRankProviderPaymentMessage(
    latestRun?.errorMessage,
  );
  const { startCheck, isBusy, isPending } = useRankCheckTrigger({
    configId: config.id,
    isRunning,
    projectId,
    onSuccess: () => setPendingCheck(null),
  });

  const { refresh: refreshMetrics, isRefreshing: metricsRefreshing } =
    useMetricsRefresh(projectId, config.id);

  const requestCheck = (count: number, keywordIds?: string[]) => {
    if (count < 50) {
      startCheck({ keywordIds });
      return;
    }

    if (isBusy) return;
    setPendingCheck({ count, keywordIds });
  };

  const rows = resultsData?.rows;
  const run = resultsData?.run;
  const checkKeywordCount = costEstimate?.keywordCount ?? rows?.length ?? 0;
  const hasBothDevices = config.devices === "both";
  const { showDesktop, showMobile } = deviceVisibility(
    config.devices,
    activeDevice,
  );
  const filtered = useMemo(
    () => applyFilters(rows ?? [], filters),
    [rows, filters],
  );
  const activeFilterCount = countActiveFilters(filters);
  const defaultSortId = showDesktop ? "desktopPosition" : "mobilePosition";
  // Fall back to the table if history disappears (e.g. device switch).
  const effectiveViewMode = historyAvailable ? viewMode : "table";

  return (
    <div className="space-y-3">
      <button
        className="btn btn-ghost btn-xs gap-1 -ml-2 text-base-content/60"
        onClick={onBack}
      >
        <ArrowLeft className="size-3" />
        بازگشت به دامنه‌ها
      </button>

      {config.lastSkipReason === "insufficient_credits" && (
        <div className="alert alert-warning text-sm py-2">
          <AlertTriangle className="size-4" />
          <span>
            آخرین بررسی زمان‌بندی‌شده به‌دلیل اعتبار ناکافی انجام نشد. برای
            ادامه ردیابی خودکار، اعتبار حساب را افزایش دهید.
          </span>
        </div>
      )}

      {latestRun?.maybeStale && (
        <div className="alert alert-warning text-sm py-2">
          <AlertTriangle className="size-4" />
          <span>
            مهلت این بررسی گذشته است. با «بررسی رتبه‌ها» می‌توانید دوباره تلاش
            کنید.
          </span>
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
            <p className="mt-1 leading-6">{providerSetup.data.issue}</p>
            <p>کلمات شما در ردیاب می‌مانند.</p>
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

      {latestRun?.status === "completed" &&
        latestRun.errorMessage &&
        !blockedByGoogle && (
          <div role="status" className="alert alert-warning text-sm">
            <AlertTriangle className="size-4" aria-hidden="true" />
            <span>
              بررسی ناقص بود. نتیجهٔ موجود ذخیره شد، اما برای بعضی کلمات یا
              دستگاه‌ها نتیجهٔ تازه‌ای نداریم.
            </span>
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
            {providerSetup.data &&
              "iranFallback" in providerSetup.data &&
              typeof providerSetup.data.iranFallback === "boolean" && (
                <p>
                  {providerSetup.data.iranFallback
                    ? "سرویس جایگزین ایران تنظیم شده است. در بررسی بعدی، اگر DataForSEO دوباره پاسخ ۴۰۲ بدهد، درخواست به این سرویس فرستاده می‌شود."
                    : "سرویس جایگزین ایران تنظیم نشده است. مدیر سایت می‌تواند آن را به‌عنوان مسیر دوم فعال کند."}
                </p>
              )}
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
      {latestRun?.status === "failed" &&
        !isRunning &&
        !blockedByGoogle &&
        !providerPaymentIssue && (
          <div className="alert alert-error text-sm py-2">
            <AlertTriangle className="size-4" />
            <span>
              <span className="font-medium">آخرین بررسی ناموفق بود.</span>{" "}
              {rankRunFailureMessage(latestRun.errorMessage)}
            </span>
          </div>
        )}

      <FreePlanAlert visible={isFreePlan} />
      {latestRun?.errorMessage &&
        !isRunning &&
        providerSetup.data?.provider === "dataforseo" && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={dataforseoHealth.isPending}
              onClick={() => dataforseoHealth.mutate()}
            >
              آزمون اتصال DataForSEO بدون مصرف اعتبار
            </button>
            <span role="status">
              {dataforseoHealth.isPending
                ? "در حال بررسی اتصال…"
                : dataforseoHealth.isError
                  ? "آزمون اتصال انجام نشد."
                  : dataforseoHealth.data?.message}
            </span>
          </div>
        )}
      {latestRun?.errorMessage &&
        !isRunning &&
        providerSetup.data?.configured &&
        (providerSetup.data.provider === "iran-playwright" ||
          ("iranFallback" in providerSetup.data &&
            providerSetup.data.iranFallback)) && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={health.isPending}
              onClick={() => health.mutate()}
            >
              آزمون اتصال سرویس ایران بدون مصرف اعتبار
            </button>
            <span role="status">
              {health.isPending
                ? "در حال بررسی اتصال…"
                : health.isError
                  ? "آزمون اتصال انجام نشد."
                  : health.data?.message}
            </span>
          </div>
        )}

      {/* Results card */}
      <div className="flex-1 flex flex-col min-w-0 border border-base-300 rounded-xl bg-base-100 overflow-hidden">
        {/* Domain header */}
        <RankTrackingDetailHeader
          config={config}
          run={run}
          hasBothDevices={hasBothDevices}
          activeDevice={activeDevice}
          onActiveDeviceChange={setActiveDevice}
          comparePeriod={comparePeriod}
          onComparePeriodChange={setComparePeriod}
          onEdit={onEdit}
          onToggleAddKeywords={() => setShowAddKeywords((c) => !c)}
          onCheckNow={() => requestCheck(checkKeywordCount)}
          checkBusy={isBusy}
          checkDisabled={
            isFreePlan ||
            checkKeywordCount === 0 ||
            providerSetup.data?.configured === false
          }
        />

        {showAddKeywords && (
          <div className="px-4 pb-3">
            <AddKeywordsPanel
              configId={config.id}
              projectId={projectId}
              onSuccess={handleKeywordsAdded}
              onCancel={() => setShowAddKeywords(false)}
            />
          </div>
        )}

        {/* Portfolio overview */}
        {(rows?.length ?? 0) > 0 && (
          <RankTrackingOverview
            device={activeDevice}
            projectId={projectId}
            configId={config.id}
          />
        )}

        {/* Table toolbar */}
        <RankTrackingTableToolbar
          showFilters={showFilters}
          onToggleFilters={() => setShowFilters((c) => !c)}
          activeFilterCount={activeFilterCount}
          isRunning={isRunning}
          latestRun={latestRun}
          keywordCount={filtered.length}
          viewMode={effectiveViewMode}
          onViewModeChange={setViewMode}
          historyAvailable={historyAvailable}
          onExport={() =>
            exportRankTrackingCsv(
              filtered,
              showDesktop,
              showMobile,
              config.domain,
              config.locationName,
            )
          }
          onExportToSheets={() =>
            exportRankTrackingToSheets(
              filtered,
              showDesktop,
              showMobile,
              config.locationName,
            )
          }
          onCopyKeywords={async () => {
            try {
              await navigator.clipboard.writeText(
                filtered.map((r) => r.keyword).join("\n"),
              );
              toast.success("کلمات کلیدی کپی شدند");
            } catch {
              toast.error(
                "مرورگر اجازهٔ کپی نداد. از خروجی فایل استفاده کنید.",
              );
            }
          }}
          onRefreshMetrics={refreshMetrics}
          metricsRefreshing={metricsRefreshing}
          hasData={filtered.length > 0}
        />

        {/* Filters panel */}
        {showFilters && (
          <FilterPanel
            filters={filters}
            setFilters={setFilters}
            activeFilterCount={activeFilterCount}
            onReset={() => setFilters(EMPTY_FILTERS)}
          />
        )}

        {/* Table */}
        <div className="p-4">
          {resultsError ? (
            <div
              role="alert"
              className="rounded-lg border border-error/30 bg-error/5 p-5 text-sm"
            >
              <p>
                دریافت رتبه‌ها انجام نشد. این خطا به معنی نبود کلمه یا افت رتبه
                نیست.
              </p>
              <button
                type="button"
                className="btn btn-sm mt-3"
                onClick={() => void retryResults()}
              >
                دریافت دوبارهٔ نتایج
              </button>
            </div>
          ) : effectiveViewMode === "history" ? (
            <RankTrackingHistoryMatrix
              cells={matrixCells ?? []}
              isLoading={matrixLoading}
              keywords={filtered.map((r) => ({
                trackingKeywordId: r.trackingKeywordId,
                keyword: r.keyword,
              }))}
            />
          ) : (
            <RankTrackingTable
              key={defaultSortId}
              totalCount={rows?.length ?? 0}
              rows={filtered}
              resultsLoading={resultsLoading}
              showDesktop={showDesktop}
              showMobile={showMobile}
              defaultSortId={defaultSortId}
              domain={config.domain}
              configId={config.id}
              projectId={projectId}
              locationCode={config.locationCode}
              locationName={config.locationName}
              serpDepth={config.serpDepth}
            />
          )}
        </div>
      </div>

      {pendingCheck && (
        <CheckConfirmModal
          keywordCount={pendingCheck.count}
          devices={config.devices}
          isPending={isPending}
          onRunNow={() =>
            startCheck({
              keywordIds: pendingCheck.keywordIds,
            })
          }
          onCancel={() => setPendingCheck(null)}
        />
      )}
    </div>
  );
}
