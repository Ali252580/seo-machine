import { ClickCost } from "@/client/components/ClickCost";
import { KeywordBookmark } from "./KeywordBookmark";
import type { KeywordBookmarks } from "../hooks/useKeywordBookmarks";
import { KeywordSource } from "./GoogleRelatedSearches";
import type { KeywordResearchControllerState } from "./types";
import { useMemo } from "react";
import {
  createColumnHelper,
  type TableOptions,
  type RowSelectionState,
} from "@tanstack/react-table";
import {
  AppDataTable,
  makeSelectionColumn,
  useAppTable,
  useSelectionAnchor,
} from "@/client/components/table/AppDataTable";
import {
  IntentBadge,
  SortHeader,
  type SortDir,
  type SortField,
} from "@/client/features/keywords/components";
import { DifficultyBadge } from "@/client/features/domain/components/DifficultyBadge";
import { formatNumber } from "@/client/features/keywords/utils";
import type { KeywordResearchRow } from "@/types/keywords";
import { EmptyFilterResults } from "./keywordResearchFilters";

type Props = {
  bookmarks: KeywordBookmarks;
  controls: KeywordResearchControllerState["controlsForm"];
  activeFilterCount: number;
  filteredRows: KeywordResearchRow[];
  overviewKeyword: KeywordResearchRow | null;
  selectedRows: Set<string>;
  setSelectedRows: (rows: Set<string>) => void;
  sortDir: SortDir;
  sortField: SortField;
  toggleSort: (field: SortField) => void;
  resetFilters: () => void;
  handleRowClick: (row: KeywordResearchRow) => void;
};

const keywordColumnHelper = createColumnHelper<KeywordResearchRow>();

export function KeywordResearchDesktopTable({
  bookmarks,
  controls,
  activeFilterCount,
  filteredRows,
  overviewKeyword,
  selectedRows,
  setSelectedRows,
  sortDir,
  sortField,
  toggleSort,
  resetFilters,
  handleRowClick,
}: Props) {
  const selectAnchorRef = useSelectionAnchor();
  const rowSelection = useMemo<RowSelectionState>(
    () =>
      Object.fromEntries(
        [...selectedRows].map((keyword) => [keyword, true]),
      ) as RowSelectionState,
    [selectedRows],
  );
  const iran = !!filteredRows[0]?.iranResearch;
  const hasVolume = filteredRows.some((row) => row.searchVolume != null);
  const columns = useMemo<TableOptions<KeywordResearchRow>["columns"]>(
    () => [
      makeSelectionColumn<KeywordResearchRow>(selectAnchorRef),
      keywordColumnHelper.accessor("keyword", {
        header: () => (
          <SortHeader
            label="کلمه کلیدی"
            field="keyword"
            current={sortField}
            dir={sortDir}
            onToggle={toggleSort}
            className="min-w-48 md:min-w-0"
          />
        ),
        cell: ({ row }) => (
          <div className={iran ? "max-w-64 leading-5" : ""}>
            <div className="flex items-center gap-1">
              <KeywordBookmark
                bookmarks={bookmarks}
                phrase={row.original.keyword}
              />
              <span
                className="block min-w-0 whitespace-normal break-words font-medium capitalize md:min-w-0 md:truncate"
                title={row.original.keyword}
              >
                {row.original.keyword}
              </span>
            </div>
            {(row.original.iranResearch ||
              row.original.fromGoogleRelated ||
              row.original.fromGoogleSuggest) && (
              <div className="text-xs font-normal whitespace-normal leading-5 text-base-content/70">
                <KeywordSource row={row.original} controls={controls} />
                {row.original.siteStats && (
                  <div className="tabular-nums text-base-content">
                    {row.original.siteStats.impressions.toLocaleString("fa-IR")}{" "}
                    نمایش ·{" "}
                    {row.original.siteStats.clicks.toLocaleString("fa-IR")} کلیک
                    · میانگین رتبهٔ{" "}
                    {row.original.siteStats.position.toLocaleString("fa-IR", {
                      maximumFractionDigits: 1,
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        ),
        meta: {
          headerClassName: "min-w-48 md:min-w-0",
          cellClassName: "min-w-48 md:min-w-0",
        },
      }),
      ...(!iran || hasVolume
        ? [
            keywordColumnHelper.accessor("searchVolume", {
              header: () => (
                <SortHeader
                  label="حجم تخمینی"
                  helpText="برآورد تعداد جست‌وجو در ماه برای کشور انتخاب‌شده. خط تیره یعنی داده موجود نیست."
                  field="searchVolume"
                  current={sortField}
                  dir={sortDir}
                  onToggle={toggleSort}
                  className="justify-end"
                />
              ),
              cell: ({ getValue }) => formatNumber(getValue()),
              meta: {
                headerClassName: "text-right",
                cellClassName:
                  "whitespace-nowrap text-right tabular-nums text-base-content/70",
              },
            }),
          ]
        : []),
      ...(!iran
        ? [
            keywordColumnHelper.accessor("cpc", {
              header: () => (
                <SortHeader
                  label="CPC"
                  helpText="هزینهٔ تخمینی هر کلیک تبلیغاتی."
                  field="cpc"
                  current={sortField}
                  dir={sortDir}
                  onToggle={toggleSort}
                  className="justify-end"
                />
              ),
              cell: ({ getValue }) => {
                const value = getValue();
                return <ClickCost usd={value} />;
              },
              meta: {
                headerClassName: "text-right",
                cellClassName:
                  "whitespace-nowrap text-right tabular-nums text-base-content/70",
              },
            }),
            keywordColumnHelper.accessor("competition", {
              header: () => (
                <SortHeader
                  label="رقابت تبلیغاتی"
                  helpText="نمایهٔ رقابت میان تبلیغ‌دهندگان Google Ads از صفر تا یک."
                  field="competition"
                  current={sortField}
                  dir={sortDir}
                  onToggle={toggleSort}
                  className="justify-end"
                />
              ),
              cell: ({ getValue }) => {
                const value = getValue();
                return value == null ? "-" : value.toFixed(2);
              },
              meta: {
                headerClassName: "text-right",
                cellClassName:
                  "whitespace-nowrap text-right tabular-nums text-base-content/70",
              },
            }),
            keywordColumnHelper.accessor("keywordDifficulty", {
              header: () => (
                <SortHeader
                  label="سختی ارگانیک"
                  helpText="برآورد اختصاصی ارائه‌دهنده از دشواری رتبه‌گیری در نتایج ارگانیک، از صفر تا صد."
                  field="keywordDifficulty"
                  current={sortField}
                  dir={sortDir}
                  onToggle={toggleSort}
                  className="justify-end"
                />
              ),
              cell: ({ getValue }) => <DifficultyBadge value={getValue()} />,
              meta: {
                headerClassName: "text-right",
                cellClassName: "text-right",
              },
            }),
          ]
        : []),
      keywordColumnHelper.accessor("intent", {
        header: iran ? "هدف احتمالی" : "هدف جست‌وجو",
        cell: ({ getValue }) => <IntentBadge intent={getValue()} />,
        meta: {
          headerClassName: "text-center",
          cellClassName: "whitespace-nowrap text-center",
        },
      }),
    ],
    [
      selectAnchorRef,
      sortDir,
      sortField,
      toggleSort,
      iran,
      hasVolume,
      bookmarks,
      controls,
    ],
  );
  const table = useAppTable({
    data: filteredRows,
    columns,
    state: { rowSelection },
    onRowSelectionChange: (updater) => {
      const next =
        typeof updater === "function" ? updater(rowSelection) : updater;
      setSelectedRows(
        new Set(
          Object.entries(next)
            .filter(([, selected]) => selected)
            .map(([keyword]) => keyword),
        ),
      );
    },
    getRowId: (row) => row.keyword,
    enableRowSelection: true,
  });

  return (
    <div className="flex-1 min-h-0">
      {filteredRows.length === 0 ? (
        <EmptyFilterResults
          activeFilterCount={activeFilterCount}
          resetFilters={resetFilters}
        />
      ) : (
        <AppDataTable
          table={table}
          className="table table-xs min-w-max md:w-full"
          wrapperClassName="h-full overflow-auto"
          getRowProps={(row) => ({
            className: `cursor-pointer border-b border-base-200 hover:bg-base-200/50 ${
              overviewKeyword?.keyword === row.original.keyword
                ? "bg-primary/5 border-l-2 border-l-primary"
                : ""
            }`,
            onClick: () => handleRowClick(row.original),
          })}
        />
      )}
    </div>
  );
}
