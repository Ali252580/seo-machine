import type {
  SearchChangesReport,
  Report,
  SearchPerformanceTableRow,
} from "./SearchPerformanceColumns";
import type { SearchPerformanceTableDimension } from "@/types/schemas/search-performance";
import { buildCsv, downloadCsv, type CsvValue } from "@/client/lib/csv";
import { exportTableToSheets } from "@/client/lib/exportToSheets";
import { captureClientEvent } from "@/client/lib/posthog";
const toPercent = (rate: number) => Math.round(rate * 10000) / 100;
export type ExportTarget = "csv" | "sheets";

type ExportTable = { filename: string; headers: string[]; rows: CsvValue[][] };

function strikingExportTable(report: Report): ExportTable {
  const stamp = `${report.range.startDate}-to-${report.range.endDate}`;
  return {
    filename: `search-performance-striking-distance-${stamp}.csv`,
    headers: ["عبارت", "صفحه", "نمایش‌ها", "کلیک‌ها", "رتبه"],
    rows: report.strikingDistance.map((row) => [
      row.query,
      row.page,
      row.impressions,
      row.clicks,
      row.position,
    ]),
  };
}

function dimensionExportTable(
  dimension: SearchPerformanceTableDimension,
  rows: SearchPerformanceTableRow[],
  stamp: string,
): ExportTable {
  const isPage = dimension === "page";
  return {
    filename: `search-performance-${isPage ? "pages" : "queries"}-${stamp}.csv`,
    headers: [isPage ? "صفحه" : "عبارت", "کلیک‌ها", "نمایش‌ها", "CTR", "رتبه"],
    rows: rows.map((row) => [
      row.key,
      row.clicks,
      row.impressions,
      row.ctr,
      row.position,
    ]),
  };
}

function runExport(table: ExportTable, target: ExportTarget): void {
  if (target === "csv") {
    downloadCsv(table.filename, buildCsv(table.headers, table.rows));
    captureClientEvent("data:export", {
      source_feature: "search_performance",
      result_count: table.rows.length,
    });
    return;
  }
  void exportTableToSheets({
    headers: table.headers,
    rows: table.rows,
    feature: "search_performance",
  });
}

export function exportStriking(report: Report, target: ExportTarget): void {
  runExport(strikingExportTable(report), target);
}

const period = (range: SearchChangesReport["periods"]["current"]) =>
  `${range.startDate} تا ${range.endDate}`;
export function exportSearchChanges(
  report: SearchChangesReport,
  target: ExportTarget,
): void {
  const { current, previous } = report.periods;
  const changes = [
    ...report.groups.losses,
    ...report.groups.gains,
    ...report.groups.onePeriod,
  ];
  runExport(
    {
      filename: `search-performance-${report.dimension}-changes-${current.startDate}-to-${current.endDate}.csv`,
      headers: [
        report.dimension === "page" ? "صفحه" : "عبارت",
        "تغییر کلیک",
        "کلیک قبل",
        "کلیک فعلی",
        "نمایش قبل",
        "نمایش فعلی",
        "نرخ کلیک قبل (٪)",
        "نرخ کلیک فعلی (٪)",
        "جایگاه قبل",
        "جایگاه فعلی",
        "دورهٔ قبل",
        "دورهٔ فعلی",
      ],
      rows: changes.map((row) => [
        row.key,
        row.clickChange,
        row.previous?.clicks,
        row.current?.clicks,
        row.previous?.impressions,
        row.current?.impressions,
        row.previous?.impressions ? toPercent(row.previous.ctr) : null,
        row.current?.impressions ? toPercent(row.current.ctr) : null,
        row.previous?.position || null,
        row.current?.position || null,
        period(previous),
        period(current),
      ]),
    },
    target,
  );
}

/** Export the full queries/pages dataset (fetched separately, not the visible
 *  page) so pagination never truncates a download. */
export function exportDimensionRows(
  dimension: SearchPerformanceTableDimension,
  rows: SearchPerformanceTableRow[],
  range: Report["range"],
  target: ExportTarget,
): void {
  const stamp = `${range.startDate}-to-${range.endDate}`;
  runExport(dimensionExportTable(dimension, rows, stamp), target);
}
