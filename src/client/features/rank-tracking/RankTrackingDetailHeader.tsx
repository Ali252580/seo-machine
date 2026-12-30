import { formatPersianDate } from "@/shared/format";
import {
  Loader2,
  MapPin,
  Monitor,
  Play,
  Plus,
  Settings,
  Smartphone,
} from "lucide-react";
import { SegmentedToggle } from "@/client/components/SegmentedToggle";
import { devicesLabel, scheduleLabel } from "@/shared/rank-tracking";
import {
  rankTargetLabel,
  SERP_LANGUAGE_OPTIONS,
} from "@/shared/keyword-locations";
import type {
  ComparePeriod,
  RankTrackingConfig,
} from "@/types/schemas/rank-tracking";

const COMPARE_PERIODS: ReadonlySet<string> = new Set([
  "1d",
  "7d",
  "30d",
  "90d",
]);
function isComparePeriod(v: string): v is ComparePeriod {
  return COMPARE_PERIODS.has(v);
}

export function RankTrackingDetailHeader({
  config,
  run,
  hasBothDevices,
  activeDevice,
  onActiveDeviceChange,
  comparePeriod,
  onComparePeriodChange,
  onEdit,
  onToggleAddKeywords,
  onCheckNow,
  checkBusy,
  checkDisabled,
}: {
  config: RankTrackingConfig;
  run:
    | { lastAttemptAt?: string; attempt?: string; lastCheckedAt: string | null }
    | null
    | undefined;
  hasBothDevices: boolean;
  activeDevice: "desktop" | "mobile";
  onActiveDeviceChange: (v: "desktop" | "mobile") => void;
  comparePeriod: ComparePeriod;
  onComparePeriodChange: (v: ComparePeriod) => void;
  onEdit: () => void;
  onToggleAddKeywords: () => void;
  onCheckNow: () => void;
  checkBusy: boolean;
  checkDisabled: boolean;
}) {
  const searchLanguage =
    config.languageCode === "fa"
      ? "فارسی"
      : (SERP_LANGUAGE_OPTIONS.find(
          (option) => option.code === config.languageCode,
        )?.label ?? config.languageCode);
  return (
    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 bg-base-100 border-b border-base-300 px-4 pt-4 pb-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2
            className="max-w-full truncate text-lg font-semibold"
            title={config.domain}
            dir="ltr"
          >
            {config.domain}
          </h2>
          <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
            <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
            {rankTargetLabel(config)}
          </span>
        </div>
        <p className="text-xs text-base-content/60">
          زبان {searchLanguage} &middot; {devicesLabel(config.devices)} &middot;
          تا {config.serpDepth.toLocaleString("fa-IR")} نتیجهٔ ارگانیک &middot;{" "}
          {scheduleLabel(config.scheduleInterval)}
          {run?.lastCheckedAt && (
            <>
              {" "}
              &middot; آخرین نمونه{" "}
              {formatPersianDate(run.lastCheckedAt, {
                timeZone: "Asia/Tehran",
                dateStyle: "short",
                timeStyle: "short",
              })}{" "}
              (به وقت تهران)
            </>
          )}
        </p>
        {run?.lastAttemptAt && (
          <p className="text-xs leading-6 mt-1">
            آخرین تلاش{" "}
            {formatPersianDate(run.lastAttemptAt, {
              dateStyle: "short",
              timeStyle: "short",
            })}{" "}
            ·{" "}
            {run.attempt === "CAPTCHA_REQUIRED"
              ? "نیاز به تأیید گوگل"
              : run.attempt === "PROVIDER_UNAVAILABLE"
                ? "سرویس در دسترس نیست"
                : run.attempt === "ERROR"
                  ? "بررسی ناقص"
                  : run.attempt === "completed"
                    ? "پایان بررسی"
                    : "در صف یا در حال بررسی"}
          </p>
        )}
        {config.nextCheckAt && (
          <p className="text-xs leading-6">
            {Date.parse(config.nextCheckAt) < Date.now()
              ? "موعد گذشته"
              : "نوبت بعدی"}{" "}
            {formatPersianDate(config.nextCheckAt, {
              dateStyle: "short",
              timeStyle: "short",
            })}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 max-sm:border-t max-sm:border-base-300 max-sm:pt-3 max-sm:[&_button]:min-h-11 max-sm:[&_select]:min-h-11">
        {hasBothDevices && (
          <SegmentedToggle
            items={[
              {
                value: "desktop" as const,
                icon: <Monitor className="size-3.5" />,
                label: "دسکتاپ",
              },
              {
                value: "mobile" as const,
                icon: <Smartphone className="size-3.5" />,
                label: "موبایل",
              },
            ]}
            value={activeDevice}
            onChange={onActiveDeviceChange}
          />
        )}
        <select
          className="select select-bordered select-sm text-xs w-auto"
          title="دوره مقایسه"
          aria-label="دورهٔ مقایسهٔ رتبه‌ها"
          value={comparePeriod}
          onChange={(e) => {
            if (isComparePeriod(e.target.value))
              onComparePeriodChange(e.target.value);
          }}
        >
          <option value="1d">نسبت به دیروز</option>
          <option value="7d">نسبت به هفته قبل</option>
          <option value="30d">نسبت به ماه قبل</option>
          <option value="90d">نسبت به ۹۰ روز قبل</option>
        </select>
        <div className="h-px w-full sm:h-6 sm:w-px bg-base-300" />
        <button className="btn btn-sm gap-1 max-sm:grow" onClick={onEdit}>
          <Settings className="size-3.5" />
          تنظیمات
        </button>
        <button
          className="btn btn-sm gap-1 max-sm:grow"
          onClick={onToggleAddKeywords}
        >
          <Plus className="size-3.5" />
          افزودن کلمه
        </button>
        <button
          type="button"
          className="btn btn-primary btn-sm gap-1 max-sm:w-full"
          onClick={onCheckNow}
          disabled={checkDisabled || checkBusy}
        >
          {checkBusy ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Play className="size-3.5" />
          )}
          {checkBusy ? "در حال بررسی…" : "بررسی رتبه‌ها"}
        </button>
      </div>
    </div>
  );
}
