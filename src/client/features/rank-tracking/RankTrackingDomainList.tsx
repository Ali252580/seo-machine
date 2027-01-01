import {
  estimateScheduledRankCheckCredits,
  isScheduledRankTrackingInterval,
} from "@/shared/rank-tracking";
import { formatPersianDate } from "@/shared/format";
import { CompetitionPanel } from "./CompetitionPanel";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  AlertTriangle,
  Archive,
  Globe,
  MapPin,
  Plus,
  ChevronRight,
  Search,
} from "lucide-react";
import {
  getRankTrackingConfigSummaries,
  updateRankTrackingConfig,
} from "@/serverFunctions/rank-tracking";
import { devicesLabel, scheduleLabel } from "@/shared/rank-tracking";
import {
  DEFAULT_RANK_TARGET,
  rankTargetLabel,
} from "@/shared/keyword-locations";
import { Modal } from "@/client/components/Modal";
import {
  applyDomainListFilters,
  countActiveDomainListFilters,
  DomainListFilterBar,
  EMPTY_DOMAIN_LIST_FILTERS,
  getDomainListFilterOptions,
  type DomainListFilters,
} from "./RankTrackingFilters";

type ConfigSummary = Awaited<
  ReturnType<typeof getRankTrackingConfigSummaries>
>[number];

// Below this many domains the list is short enough to scan by eye, so the
// filter controls are more chrome than help. Still shown if filters are active
// (e.g. archiving dropped the count) so they never get orphaned.
const FILTER_BAR_MIN_DOMAINS = 6;

export function RankTrackingDomainList({
  projectId,
  onAddDomain,
}: {
  projectId: string;
  onAddDomain: () => void;
}) {
  const queryClient = useQueryClient();
  const [archiveTarget, setArchiveTarget] = useState<ConfigSummary | null>(
    null,
  );
  const [filters, setFilters] = useState<DomainListFilters>(
    EMPTY_DOMAIN_LIST_FILTERS,
  );
  const {
    data: summaries,
    isPending,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["rankTrackingConfigSummaries", projectId],
    queryFn: () => getRankTrackingConfigSummaries({ data: { projectId } }),
  });
  const allSummaries = useMemo(() => summaries ?? [], [summaries]);
  const filteredSummaries = useMemo(
    () => applyDomainListFilters(allSummaries, filters),
    [allSummaries, filters],
  );
  const filterOptions = useMemo(
    () => getDomainListFilterOptions(allSummaries),
    [allSummaries],
  );
  const activeFilterCount = countActiveDomainListFilters(filters);

  const archiveMutation = useMutation({
    mutationFn: (configId: string) =>
      updateRankTrackingConfig({
        data: { projectId, configId, isActive: false },
      }),
    onSuccess: () => {
      setArchiveTarget(null);
      void queryClient.invalidateQueries({
        queryKey: ["rankTrackingConfigSummaries", projectId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["rankTrackingConfigs", projectId],
      });
      toast.success("دامنه بایگانی شد");
    },
  });

  return (
    <div className="card bg-base-100 border border-base-300">
      <div className="card-body gap-0 p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 pb-3">
          <div>
            <h2 className="text-sm font-semibold">دامنه‌های تحت ردیابی</h2>
            {!isPending && !isError && allSummaries.length > 0 && (
              <p className="mt-1 text-sm font-medium text-primary">
                {filteredSummaries.length.toLocaleString("fa")} ردیف ·{" "}
                {filteredSummaries
                  .reduce((n, s) => n + s.keywordCount, 0)
                  .toLocaleString("fa")}{" "}
                کلمهٔ تحت ردیابی
              </p>
            )}
            <p className="mt-1 flex items-center gap-1 text-xs text-base-content/70">
              <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
              پیش‌فرض دامنه‌های جدید
              <strong>{rankTargetLabel(DEFAULT_RANK_TARGET)}</strong>
            </p>
          </div>
          <button
            className="btn btn-primary min-h-11 gap-1"
            onClick={onAddDomain}
          >
            <Plus className="size-3.5" />
            افزودن دامنه
          </button>
        </div>
        <CompetitionPanel projectId={projectId} />
        {(allSummaries.length >= FILTER_BAR_MIN_DOMAINS ||
          activeFilterCount > 0) && (
          <DomainListFilterBar
            filters={filters}
            options={filterOptions}
            activeFilterCount={activeFilterCount}
            onChange={setFilters}
            onReset={() => setFilters(EMPTY_DOMAIN_LIST_FILTERS)}
          />
        )}
        <div className="divide-y divide-base-300 border-t border-base-300">
          {isPending ? (
            <div className="space-y-4 px-5 py-4" aria-busy>
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="space-y-2">
                  <div className="skeleton h-4 w-48" />
                  <div className="skeleton h-3 w-72 max-w-full" />
                </div>
              ))}
            </div>
          ) : isError ? (
            <div role="alert" className="px-5 py-6 text-sm text-error">
              دریافت ردیابی‌های این پروژه انجام نشد.
              <button
                className="btn btn-sm btn-outline ms-3"
                onClick={() => void refetch()}
              >
                تلاش دوباره
              </button>
            </div>
          ) : allSummaries.length === 0 ? (
            <div className="px-5 py-10 text-center space-y-2">
              <div className="mx-auto flex size-10 items-center justify-center rounded-xl bg-base-200">
                <Globe className="size-5 text-base-content/40" />
              </div>
              <p className="text-sm font-medium text-base-content/70">
                هنوز دامنه‌ای برای ردیابی اضافه نشده است
              </p>
              <p className="text-xs text-base-content/40">
                برای شروع ردیابی، دامنه را اضافه کنید.
              </p>
            </div>
          ) : filteredSummaries.length === 0 ? (
            <div className="px-5 py-10 text-center space-y-3">
              <div className="mx-auto flex size-10 items-center justify-center rounded-xl bg-base-200">
                <Search className="size-5 text-base-content/40" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-base-content/70">
                  دامنه‌ای مطابق فیلترها پیدا نشد
                </p>
                <p className="text-xs text-base-content/40">
                  جستجو را پاک کنید یا فیلترها را تغییر دهید.
                </p>
              </div>
              <button
                className="btn btn-ghost btn-xs"
                onClick={() => setFilters(EMPTY_DOMAIN_LIST_FILTERS)}
                disabled={activeFilterCount === 0}
              >
                پاک‌کردن فیلترها
              </button>
            </div>
          ) : (
            filteredSummaries.map((summary) => (
              <DomainRow
                key={summary.id}
                projectId={projectId}
                summary={summary}
                onArchive={() => setArchiveTarget(summary)}
              />
            ))
          )}
        </div>
      </div>

      {archiveTarget && (
        <Modal
          onClose={() => setArchiveTarget(null)}
          labelledBy="archive-domain-title"
        >
          <h3 id="archive-domain-title" className="text-lg font-semibold">
            دامنه {archiveTarget.domain} بایگانی شود؟
          </h3>
          <p className="text-sm text-base-content/70">
            بررسی‌های زمان‌بندی‌شده متوقف می‌شوند و دامنه از فهرست پنهان می‌شود.
            تاریخچه رتبه‌ها حفظ خواهد شد.
          </p>
          <div className="flex justify-end gap-2">
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => setArchiveTarget(null)}
            >
              انصراف
            </button>
            <button
              className="btn btn-error btn-sm gap-1"
              onClick={() => archiveMutation.mutate(archiveTarget.id)}
              disabled={archiveMutation.isPending}
            >
              <Archive className="size-3.5" />
              بایگانی
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function DomainRow({
  projectId,
  summary,
  onArchive,
}: {
  projectId: string;
  summary: ConfigSummary;
  onArchive: () => void;
}) {
  return (
    <div className="relative flex w-full items-center gap-3 px-3 py-3 sm:px-4 pointer-fine:py-2 transition-colors hover:bg-base-200/50">
      <Link
        to="/p/$projectId/rank-tracking/$configId"
        params={{ projectId, configId: summary.id }}
        className="absolute inset-0 z-0"
        aria-label={`بازکردن ${summary.domain}، ${rankTargetLabel(summary)}`}
      />
      <div className="min-w-0 flex-1 pointer-events-none">
        <p className="font-medium truncate">
          {summary.independent && "ردیاب مستقل · "}
          <bdi>{summary.domain}</bdi>
        </p>
        {summary.isActive &&
          isScheduledRankTrackingInterval(summary.scheduleInterval) && (
            <p className="text-xs">
              برآورد ماهانه{" "}
              {estimateScheduledRankCheckCredits(
                summary.keywordCount,
                summary.devices,
                summary.serpDepth,
                summary.scheduleInterval,
              ).monthlyCostCredits.toLocaleString("fa")}{" "}
              اعتبار
            </p>
          )}
        <p className="text-xs text-base-content/60">
          <strong className="text-base-content/80">
            {rankTargetLabel(summary)}
          </strong>{" "}
          &middot; {devicesLabel(summary.devices)} &middot;{" "}
          {scheduleLabel(summary.scheduleInterval)}
          {summary.lastRunCompletedAt && (
            <>
              {" "}
              &middot; آخرین تلاش{" "}
              {formatPersianDate(summary.lastRunCompletedAt)}
              {summary.lastRunStatus === "partial"
                ? " · ناقص"
                : summary.lastRunStatus === "failed"
                  ? " · ناموفق"
                  : ""}
            </>
          )}
        </p>
        <p className="text-xs mt-1">
          آخرین بررسی کامل{" "}
          {summary.lastCheckedAt
            ? formatPersianDate(summary.lastCheckedAt)
            : "ثبت نشده"}
        </p>
        {summary.lastSkipReason === "insufficient_credits" && (
          <p className="flex items-center gap-1 text-xs text-warning">
            <AlertTriangle className="size-3" />
            بررسی زمان‌بندی‌شده به‌دلیل اعتبار ناکافی انجام نشد
          </p>
        )}
        {summary.lastSkipReason === "plan_required" && (
          <p className="flex items-center gap-1 text-xs text-warning">
            <AlertTriangle className="size-3" />
            بررسی زمان‌بندی‌شده به بسته پولی نیاز دارد
          </p>
        )}
      </div>
      <div className="hidden sm:flex items-center gap-6 text-sm pointer-events-none">
        {summary.keywordCount > 0 && (
          <div className="text-center">
            <p className="text-xs uppercase tracking-wide text-base-content/60">
              کلمات کلیدی
            </p>
            <p className="font-mono font-medium">
              {summary.keywordCount.toLocaleString("fa")}
            </p>
          </div>
        )}
      </div>
      <button
        type="button"
        className="btn btn-ghost btn-square size-11 sm:size-9 text-base-content/65 hover:text-error relative z-10"
        title="بایگانی دامنه"
        aria-label={`بایگانی دامنهٔ ${summary.domain}`}
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          onArchive();
        }}
      >
        <Archive className="size-4" />
      </button>
      <ChevronRight className="size-4 shrink-0 text-base-content/40 pointer-events-none rtl:rotate-180" />
    </div>
  );
}
