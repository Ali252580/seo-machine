import { ExternalUrlCell } from "@/client/components/table/url";
import { createColumnHelper, type TableOptions } from "@tanstack/react-table";
import type { MutableRefObject } from "react";
import { makeSelectionColumn } from "@/client/components/table/AppDataTable";
import { SortableHeader } from "@/client/components/table/SortableHeader";
import type { SelectionAnchor } from "@/client/components/table/tableSelection";
import type {
  getSearchPerformanceChanges,
  getSearchPerformanceReport,
  getSearchPerformanceTable,
} from "@/serverFunctions/searchPerformance";

export type SearchChangesReport = Extract<
  Awaited<ReturnType<typeof getSearchPerformanceChanges>>,
  { connected: true }
>;

export type Report = Extract<
  Awaited<ReturnType<typeof getSearchPerformanceReport>>,
  { connected: true }
>;
export type SearchPerformanceTableRow = Extract<
  Awaited<ReturnType<typeof getSearchPerformanceTable>>,
  { connected: true }
>["rows"][number];
type DimensionRow = SearchPerformanceTableRow;
type StrikingRow = Report["strikingDistance"][number];

const numberFormat = new Intl.NumberFormat("fa-IR");

export function formatCount(value: number): string {
  return numberFormat.format(Math.round(value));
}

export function formatCtr(value: number): string {
  return formatPosition(value * 100) + "٪";
}

export function formatPosition(value: number): string {
  return value.toLocaleString("fa-IR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

const rightAligned = {
  headerClassName: "text-right",
  cellClassName: "text-right tabular-nums",
} as const;

const dimensionHelper = createColumnHelper<DimensionRow>();

export function buildDimensionColumns(
  keyLabel: string,
): TableOptions<DimensionRow>["columns"] {
  return [
    dimensionHelper.accessor("key", {
      enableSorting: false,
      header: () => keyLabel,
      cell: ({ row }) => {
        const value = row.original.key;
        return /^https?:\/\//.test(value) ? (
          <ExternalUrlCell value={value} />
        ) : (
          <bdi className="block max-w-xl truncate" title={value}>
            {value}
          </bdi>
        );
      },
    }),
    dimensionHelper.accessor("clicks", {
      header: ({ column }) => (
        <SortableHeader column={column} label="کلیک‌ها" align="right" />
      ),
      cell: ({ row }) => formatCount(row.original.clicks),
      meta: rightAligned,
    }),
    dimensionHelper.accessor("impressions", {
      header: ({ column }) => (
        <SortableHeader column={column} label="نمایش‌ها" align="right" />
      ),
      cell: ({ row }) => formatCount(row.original.impressions),
      meta: rightAligned,
    }),
    dimensionHelper.accessor("ctr", {
      header: ({ column }) => (
        <SortableHeader column={column} label="نرخ کلیک" align="right" />
      ),
      cell: ({ row }) => formatCtr(row.original.ctr),
      meta: rightAligned,
    }),
    dimensionHelper.accessor("position", {
      header: ({ column }) => (
        <SortableHeader column={column} label="رتبه" align="right" />
      ),
      cell: ({ row }) => formatPosition(row.original.position),
      meta: rightAligned,
    }),
  ];
}

const strikingHelper = createColumnHelper<StrikingRow>();

export function buildStrikingColumns(
  anchorRef: MutableRefObject<SelectionAnchor | null>,
): TableOptions<StrikingRow>["columns"] {
  return [
    makeSelectionColumn<StrikingRow>(anchorRef),
    strikingHelper.accessor("query", {
      enableSorting: false,
      header: () => "عبارت",
      cell: ({ row }) => (
        <span className="block max-w-xs truncate" title={row.original.query}>
          {row.original.query}
        </span>
      ),
    }),
    strikingHelper.accessor("page", {
      enableSorting: false,
      header: () => "صفحه",
      // GSC page keys are canonical http(s) URLs of the verified property;
      // the scheme check is defense-in-depth before rendering an href.
      cell: ({ row }) =>
        /^https?:\/\//.test(row.original.page) ? (
          <ExternalUrlCell
            value={row.original.page}
            className="link link-hover inline-flex items-center gap-1 max-w-sm"
          />
        ) : (
          <span className="block max-w-sm truncate" title={row.original.page}>
            {row.original.page}
          </span>
        ),
    }),
    strikingHelper.accessor("impressions", {
      header: ({ column }) => (
        <SortableHeader column={column} label="نمایش‌ها" align="right" />
      ),
      cell: ({ row }) => formatCount(row.original.impressions),
      meta: rightAligned,
    }),
    strikingHelper.accessor("clicks", {
      header: ({ column }) => (
        <SortableHeader column={column} label="کلیک‌ها" align="right" />
      ),
      cell: ({ row }) => formatCount(row.original.clicks),
      meta: rightAligned,
    }),
    strikingHelper.accessor("position", {
      header: ({ column }) => (
        <SortableHeader column={column} label="رتبه" align="right" />
      ),
      cell: ({ row }) => formatPosition(row.original.position),
      meta: rightAligned,
    }),
  ];
}
