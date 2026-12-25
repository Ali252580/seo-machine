import { cpcTable } from "@/client/lib/cpc";
import { useClickRate } from "@/client/components/ClickCost";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { buildCsv, downloadCsv } from "@/client/lib/csv";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { exportTableToSheets } from "@/client/lib/exportToSheets";
import { captureClientEvent } from "@/client/lib/posthog";
import { exportSavedKeywords } from "@/serverFunctions/keywords";
import type { SavedKeywordRow } from "@/types/keywords";
import type { ExportSavedKeywordsInput } from "@/types/schemas/keywords";
import type { AppliedSavedKeywordsFilters } from "./savedKeywordsFilterTypes";
import {
  SAVED_KEYWORD_EXPORT_HEADERS,
  savedKeywordExportRow,
} from "./savedKeywordsUtils";

export function useSavedKeywordsExport(params: {
  projectId: string;
  appliedFilters: AppliedSavedKeywordsFilters;
  selectedTagIds: string[];
  sort: ExportSavedKeywordsInput["sort"];
  order: ExportSavedKeywordsInput["order"];
}) {
  const rate = useClickRate();
  const [exporting, setExporting] = useState<"csv" | "sheets" | null>(null);
  const [exportingSelection, setExportingSelection] = useState<
    "csv" | "sheets" | null
  >(null);

  const exportInput = useMemo<ExportSavedKeywordsInput>(
    () => ({
      projectId: params.projectId,
      ...params.appliedFilters,
      tagIds:
        params.selectedTagIds.length > 0 ? params.selectedTagIds : undefined,
      sort: params.sort,
      order: params.order,
    }),
    [
      params.appliedFilters,
      params.order,
      params.projectId,
      params.selectedTagIds,
      params.sort,
    ],
  );

  const loadFilteredRows = async () => {
    const result = await exportSavedKeywords({ data: exportInput });
    return result.rows;
  };

  const exportFilteredCsv = async () => {
    setExporting("csv");
    try {
      const rows = await loadFilteredRows();
      if (rows.length === 0) {
        toast.error("No keywords to export");
        return;
      }
      downloadKeywordCsv(rows, rate);
      captureClientEvent("data:export", {
        source_feature: "saved_keywords",
        result_count: rows.length,
      });
    } catch (error) {
      toast.error(getStandardErrorMessage(error, "Could not export CSV"));
    } finally {
      setExporting(null);
    }
  };

  const exportFilteredSheets = async () => {
    setExporting("sheets");
    try {
      const rows = await loadFilteredRows();
      await exportTableToSheets({
        ...cpcTable(
          SAVED_KEYWORD_EXPORT_HEADERS,
          rows.map(savedKeywordExportRow),
          rate,
          2,
        ),
        feature: "saved_keywords",
      });
    } catch (error) {
      toast.error(getStandardErrorMessage(error, "Could not export to Sheets"));
    } finally {
      setExporting(null);
    }
  };

  const exportSelectionCsv = (selectedRows: SavedKeywordRow[]) => {
    if (selectedRows.length === 0) return;
    setExportingSelection("csv");
    try {
      downloadKeywordCsv(selectedRows, rate);
      captureClientEvent("data:export", {
        source_feature: "saved_keywords",
        result_count: selectedRows.length,
        scope: "selection",
      });
    } finally {
      setExportingSelection(null);
    }
  };

  const exportSelectionSheets = async (selectedRows: SavedKeywordRow[]) => {
    if (selectedRows.length === 0) return;
    setExportingSelection("sheets");
    try {
      await exportTableToSheets({
        ...cpcTable(
          SAVED_KEYWORD_EXPORT_HEADERS,
          selectedRows.map(savedKeywordExportRow),
          rate,
          2,
        ),
        feature: "saved_keywords",
      });
    } catch (error) {
      toast.error(getStandardErrorMessage(error, "Could not export to Sheets"));
    } finally {
      setExportingSelection(null);
    }
  };

  return {
    exporting,
    exportingSelection,
    exportFilteredCsv,
    exportFilteredSheets,
    exportSelectionCsv,
    exportSelectionSheets,
  };
}

function downloadKeywordCsv(raw: SavedKeywordRow[], rate: number | null) {
  const { headers, rows } = cpcTable(
    SAVED_KEYWORD_EXPORT_HEADERS,
    raw.map(savedKeywordExportRow),
    rate,
    2,
  );
  const csvRows = rows.map((row) =>
    row.map((cell, index) =>
      ((index === 2 && !rate) || index === 3) && typeof cell === "number"
        ? cell.toFixed(2)
        : cell,
    ),
  );
  downloadCsv("saved-keywords.csv", buildCsv(headers, csvRows));
}
