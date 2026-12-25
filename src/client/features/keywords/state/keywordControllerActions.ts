import { cpcTable } from "@/client/lib/cpc";
import { useClickRate } from "@/client/components/ClickCost";
import { ideaSources } from "@/shared/iranKeywordResearch";
import { useMemo } from "react";
import { toast } from "sonner";
import { buildCsv, type CsvValue, downloadCsv } from "@/client/lib/csv";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { captureClientEvent } from "@/client/lib/posthog";
import type { KeywordResearchRow } from "@/types/keywords";
import type { SaveKeywordsInput } from "@/types/schemas/keywords";
import type { SortDir, SortField } from "@/client/features/keywords/components";
import type {
  KeywordMode,
  ResultLimit,
} from "@/client/features/keywords/keywordResearchTypes";
import type { KeywordResearchControllerInput } from "./useKeywordResearchController";

export const KEYWORD_RESEARCH_HEADERS = [
  "Keyword",
  "Volume",
  "CPC",
  "Competition",
  "Organic difficulty",
  "Intent",
  "Iran sources",
  "Iran site impressions",
  "Iran site clicks",
  "Iran site average position",
  "Period start",
  "Period end",
];

export function keywordResearchExportRow(row: KeywordResearchRow): CsvValue[] {
  return [
    row.keyword,
    row.searchVolume ?? "",
    row.cpc ?? "",
    row.competition ?? "",
    row.keywordDifficulty ?? "",
    row.intent,
    row.iranResearch ? ideaSources(row) : "",
    row.siteStats?.impressions ?? "",
    row.siteStats?.clicks ?? "",
    row.siteStats?.position ?? "",
    row.siteStats?.start ?? "",
    row.siteStats?.end ?? "",
  ];
}

type SaveExportActionParams = {
  selectedRows: Set<string>;
  rows: KeywordResearchRow[];
  filteredRows: KeywordResearchRow[];
  input: KeywordResearchControllerInput;
  saveKeywordsMutate: (
    variables: SaveKeywordsInput,
    options: {
      onSuccess: () => void;
      onError: (error: unknown) => void;
    },
  ) => void;
  setShowSaveDialog: (show: boolean) => void;
};

export function parseKeywordInput(value: string) {
  return value
    .split(/[\n,،]/)
    .map((keyword) => keyword.trim())
    .filter(Boolean);
}

/**
 * Stable identity for a keyword-research request. Used to dedup the
 * URL-driven search trigger against the form-submit path so the same
 * params don't fire two requests back-to-back.
 */
export function buildKeywordSearchKey(params: {
  keyword: string;
  locationCode: number | undefined;
  resultLimit: ResultLimit;
  mode: KeywordMode;
  clickstream: boolean;
}) {
  return [
    parseKeywordInput(params.keyword).join(""),
    params.locationCode,
    params.resultLimit,
    params.mode,
    params.clickstream ? "cs" : "",
  ].join("|");
}

export function getNextSortParams(
  currentField: SortField,
  currentDirection: SortDir,
  targetField: SortField,
): { sort: SortField; order: SortDir } {
  if (currentField !== targetField) {
    return { sort: targetField, order: "desc" };
  }

  return {
    sort: currentField,
    order: currentDirection === "asc" ? "desc" : "asc",
  };
}

export function useSaveAndExportActions(params: SaveExportActionParams) {
  const rate = useClickRate();
  const {
    selectedRows,
    rows,
    filteredRows,
    input,
    saveKeywordsMutate,
    setShowSaveDialog,
  } = params;

  const handleSaveKeywords = () => {
    if (selectedRows.size === 0) {
      toast.error("ابتدا یک کلمهٔ کلیدی انتخاب کنید.");
      return;
    }
    setShowSaveDialog(true);
  };

  const saveTerms = (terms: Set<string>) => {
    if (!terms.size) return;
    const metrics = rows
      .filter((row) => terms.has(row.keyword))
      .map((row) => ({
        keyword: row.keyword,
        searchVolume: row.searchVolume,
        cpc: row.cpc,
        competition: row.competition,
        keywordDifficulty: row.keywordDifficulty,
        intent: row.intent,
        monthlySearches: row.trend,
      }));

    saveKeywordsMutate(
      {
        projectId: input.projectId,
        keywords: [...terms],
        locationCode: input.locationCode,
        metrics,
      },
      {
        onSuccess: () => {
          captureClientEvent("keyword:save", {
            source_feature: "keyword_research",
            keyword_count: terms.size,
          });
          toast.success(
            `${terms.size.toLocaleString("fa-IR")} عبارت در فهرست این پروژه ذخیره شد.`,
          );
          setShowSaveDialog(false);
        },
        onError: (error: unknown) => {
          toast.error(
            getStandardErrorMessage(error, "ذخیرهٔ کلمات انجام نشد."),
          );
        },
      },
    );
  };

  const sheetsExportRows: CsvValue[][] = useMemo(
    () => filteredRows.map(keywordResearchExportRow),
    [filteredRows],
  );

  const exportCsv = () => {
    if (sheetsExportRows.length === 0) {
      toast.error("داده‌ای برای خروجی گرفتن وجود ندارد.");
      return;
    }
    downloadKeywordResearchCsv(sheetsExportRows, rate);
    captureClientEvent("data:export", {
      source_feature: "keyword_research",
      result_count: sheetsExportRows.length,
    });
  };

  return {
    handleSaveKeywords,
    confirmSave: () => saveTerms(selectedRows),
    saveTerms,
    exportCsv,
    sheetsExportRows,
  };
}

export function downloadKeywordResearchCsv(
  raw: CsvValue[][],
  rate: number | null = null,
) {
  const { headers, rows } = cpcTable(KEYWORD_RESEARCH_HEADERS, raw, rate, 2);
  // CSV file keeps cents-formatted CPC/competition for human readability.
  const csvRows = rows.map((row) =>
    row.map((cell, idx) =>
      ((idx === 2 && !rate) || idx === 3) && typeof cell === "number"
        ? cell.toFixed(2)
        : cell,
    ),
  );
  downloadCsv("keyword-research.csv", buildCsv(headers, csvRows));
}
