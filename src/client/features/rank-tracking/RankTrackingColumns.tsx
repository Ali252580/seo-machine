import { useMemo, type MutableRefObject } from "react";
import { ArrowUp, ArrowDown } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { makeSelectionColumn } from "@/client/components/table/AppDataTable";
import type { RankTrackingRow } from "@/types/schemas/rank-tracking";
import { formatPersianDate } from "@/shared/format";
import { formatLocationLabel, IRAN_LOCATION_CODE } from "@/shared/keyword-locations";
import {
  CpcCell,
  DeviceRankCell,
  DeviceUrlCell,
  DifficultyCell,
  SerpFeatureTags,
  VolumeCell,
} from "./RankTrackingTableParts";
import type { SelectionAnchor } from "@/client/components/table/tableSelection";

const HEADER_TOOLTIPS: Record<string, string> = {
  keyword: "عبارت جستجویی که رتبه آن در گوگل ردیابی می‌شود",
  volume: "برآورد تقاضای ماهانه بر اساس سیگنال‌های نتایج گوگل",
  kd: "برآورد سختی کلمه از ۰ تا ۱۰۰",
  cpc: "برآورد هزینه هر کلیک به دلار",
  desktopPosition: "رتبه فعلی در گوگل و تغییر آن نسبت به دوره مقایسه",
  mobilePosition: "رتبه فعلی در گوگل و تغییر آن نسبت به دوره مقایسه",
  url: "صفحه‌ای از سایت شما که برای این کلمه رتبه گرفته است",
  serp: "ویژگی‌های ویژه صفحه نتایج مانند پاسخ هوش مصنوعی و پرسش‌های مرتبط",
};

export function SortableHeader({
  column,
  label,
  id,
  tooltip,
}: {
  column: {
    getIsSorted: () => false | "asc" | "desc";
    getToggleSortingHandler: () => ((event: unknown) => void) | undefined;
  };
  label: string;
  id: string;
  tooltip?: string;
}) {
  const sorted = column.getIsSorted();
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1 text-xs uppercase tracking-wide font-medium text-base-content/60 transition-colors hover:text-base-content"
      onClick={column.getToggleSortingHandler()}
      title={tooltip ?? HEADER_TOOLTIPS[id]}
      aria-label={`مرتب‌سازی بر اساس ${label}`}
      aria-pressed={!!sorted}
    >
      {label}
      {sorted === "asc" ? (
        <ArrowUp className="size-3 shrink-0" />
      ) : sorted === "desc" ? (
        <ArrowDown className="size-3 shrink-0" />
      ) : null}
    </button>
  );
}

// Local configs fetch volume scoped to the tracked city, so the header must
// say which number the user is looking at — national volume can overstate
// local demand by orders of magnitude.
function makeVolumeColumn(locationLabel?: string): ColumnDef<RankTrackingRow> {
  return {
    id: "volume",
    accessorFn: (row) => row.searchVolume ?? undefined,
    header: ({ column }) => (
      <SortableHeader
        column={column}
        label={locationLabel ? "حجم محلی تخمینی" : "حجم تخمینی"}
        id="volume"
        tooltip={
          locationLabel
            ? `برآورد تقاضای ماهانه در ${locationLabel} بر اساس سیگنال‌های نتایج گوگل`
            : undefined
        }
      />
    ),
    size: 90,
    cell: ({ getValue }) => (
      <VolumeCell value={getValue<number | undefined>() ?? null} />
    ),
    sortUndefined: "last",
  };
}

const kdColumn: ColumnDef<RankTrackingRow> = {
  id: "kd",
  accessorFn: (row) => row.keywordDifficulty ?? undefined,
  header: ({ column }) => (
    <SortableHeader column={column} label="سختی تخمینی" id="kd" />
  ),
  size: 70,
  cell: ({ getValue }) => (
    <DifficultyCell value={getValue<number | undefined>() ?? null} />
  ),
  sortUndefined: "last",
};

const cpcColumn: ColumnDef<RankTrackingRow> = {
  id: "cpc",
  accessorFn: (row) => row.cpc ?? undefined,
  header: ({ column }) => (
    <SortableHeader column={column} label="CPC تخمینی" id="cpc" />
  ),
  size: 80,
  cell: ({ getValue }) => (
    <CpcCell value={getValue<number | undefined>() ?? null} />
  ),
  sortUndefined: "last",
};

function makeKeywordColumn(
  onKeywordClick: (row: RankTrackingRow) => void,
): ColumnDef<RankTrackingRow> {
  return {
    id: "keyword",
    accessorKey: "keyword",
    header: ({ column }) => (
      <SortableHeader column={column} label="کلمه کلیدی" id="keyword" />
    ),
    cell: ({ row }) => (
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          className="min-w-0 max-w-64 truncate text-start font-medium link link-hover decoration-dotted underline-offset-2"
          dir="auto"
          onClick={() => onKeywordClick(row.original)}
          title={row.original.keyword}
        >
          {row.original.keyword}
        </button>
        {row.original.matchCase && (
          <span
            className="badge badge-xs cursor-help bg-base-300 border-0 text-base-content/70"
            title="دقیقاً با همین حروف ردیابی می‌شود"
          >
            Aa
          </span>
        )}
      </div>
    ),
    sortingFn: "alphanumeric",
  };
}

function makeDeviceColumn(
  device: "desktop" | "mobile",
): ColumnDef<RankTrackingRow> {
  const id = device === "desktop" ? "desktopPosition" : "mobilePosition";
  return {
    id,
    accessorFn: (row) => row[device].position ?? undefined,
    header: ({ column }) => (
      <SortableHeader
        column={column}
        label={device === "desktop" ? "رتبه دسکتاپ" : "رتبه موبایل"}
        id={id}
      />
    ),
    size: 120,
    maxSize: 140,
    cell: ({ row }) => (
      <div className="flex items-center gap-2 whitespace-nowrap">
        <DeviceRankCell result={row.original[device]} />
        {row.original[device].checkedAt && (
          <div
            className="text-[10px] text-base-content/50"
            title="زمان ثبت نتیجه به وقت تهران"
          >
            {formatPersianDate(row.original[device].checkedAt, {
              dateStyle: "short",
              timeStyle: "short",
            })}
          </div>
        )}
      </div>
    ),
    sortUndefined: "last",
  };
}

function makeUrlColumn(
  device: "desktop" | "mobile",
  domain: string,
): ColumnDef<RankTrackingRow> {
  return {
    id: device === "desktop" ? "desktopUrl" : "mobileUrl",
    enableSorting: false,
    header: () => (
      <span
        className="text-xs uppercase tracking-wide font-medium text-base-content/60 cursor-help"
        title={HEADER_TOOLTIPS.url}
      >
        {device === "desktop" ? "صفحه در دسکتاپ" : "صفحه در موبایل"}
      </span>
    ),
    size: 240,
    cell: ({ row }) => (
      <DeviceUrlCell result={row.original[device]} domain={domain} />
    ),
  };
}

function makeSerpColumn(
  device: "desktop" | "mobile",
): ColumnDef<RankTrackingRow> {
  return {
    id: device === "desktop" ? "desktopSerp" : "mobileSerp",
    enableSorting: false,
    header: () => (
      <span
        className="text-xs uppercase tracking-wide font-medium text-base-content/60 cursor-help"
        title={HEADER_TOOLTIPS.serp}
      >
        {device === "desktop"
          ? "ویژگی‌های نتایج دسکتاپ"
          : "ویژگی‌های نتایج موبایل"}
      </span>
    ),
    cell: ({ row }) => {
      const features = row.original[device].serpFeatures;
      if (features.length === 0) return null;
      return <SerpFeatureTags features={features} />;
    },
  };
}

export function useRankTrackingColumns(options: {
  showDesktop: boolean;
  showMobile: boolean;
  domain: string;
  selectAnchorRef: MutableRefObject<SelectionAnchor | null>;
  onKeywordClick: (row: RankTrackingRow) => void;
  locationName?: string | null;
  locationCode: number;
}): ColumnDef<RankTrackingRow>[] {
  const {
    showDesktop,
    showMobile,
    domain,
    selectAnchorRef,
    onKeywordClick,
    locationName,
    locationCode,
  } = options;
  const locationLabel = locationName
    ? formatLocationLabel(locationName, 2)
    : undefined;
  return useMemo(() => {
    const cols: ColumnDef<RankTrackingRow>[] = [
      makeSelectionColumn<RankTrackingRow>(selectAnchorRef),
      makeKeywordColumn(onKeywordClick),
    ];
    if (showMobile) cols.push(makeDeviceColumn("mobile"));
    if (showDesktop) cols.push(makeDeviceColumn("desktop"));
    if (showMobile) cols.push(makeUrlColumn("mobile", domain));
    if (showDesktop) cols.push(makeUrlColumn("desktop", domain));
    if (locationCode !== IRAN_LOCATION_CODE)
      cols.push(makeVolumeColumn(locationLabel), kdColumn, cpcColumn);
    if (showDesktop) {
      cols.push(makeSerpColumn("desktop"));
    }
    if (showMobile) {
      cols.push(makeSerpColumn("mobile"));
    }
    return cols;
  }, [
    showDesktop,
    showMobile,
    domain,
    selectAnchorRef,
    onKeywordClick,
    locationLabel,
    locationCode,
  ]);
}
