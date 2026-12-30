import { contentTopicSearch } from "@/client/features/content/contentWorkspaceData";
import { ClickCost } from "@/client/components/ClickCost";
import {
  createColumnHelper,
  type TableOptions,
  type OnChangeFn,
  type RowSelectionState,
  type SortingState,
} from "@tanstack/react-table";
import { FilePenLine, Search } from "lucide-react";
import { useMemo } from "react";
import {
  AppDataTable,
  makeSelectionColumn,
  useAppTable,
  useSelectionAnchor,
} from "@/client/components/table/AppDataTable";
import { SortableHeader } from "@/client/components/table/SortableHeader";
import { DifficultyBadge } from "@/client/features/domain/components/DifficultyBadge";
import { SavedIntent, SavedSignals } from "./SavedSignals";
import type { SavedKeywordRow } from "@/types/keywords";
import { TagChip } from "./TagChip";
import {
  formatSavedKeywordDate,
  formatSavedKeywordNumber,
} from "./savedKeywordsUtils";

const columnHelper = createColumnHelper<SavedKeywordRow>();

export function SavedKeywordsTable({
  projectId,
  rows,
  rowSelection,
  sorting,
  isLoading,
  hasActiveFilters,
  onClearFilters,
  onRowSelectionChange,
  onSortingChange,
}: {
  projectId: string;
  rows: SavedKeywordRow[];
  rowSelection: RowSelectionState;
  sorting: SortingState;
  isLoading: boolean;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  onRowSelectionChange: OnChangeFn<RowSelectionState>;
  onSortingChange: OnChangeFn<SortingState>;
}) {
  const selectAnchorRef = useSelectionAnchor();
  const columns = useMemo<TableOptions<SavedKeywordRow>["columns"]>(
    () => [
      makeSelectionColumn<SavedKeywordRow>(selectAnchorRef),
      columnHelper.accessor("keyword", {
        header: ({ column }) => (
          <SortableHeader column={column} label="کلمه کلیدی" />
        ),
        cell: ({ row }) => (
          <div className="min-w-32 max-w-72 whitespace-normal [overflow-wrap:anywhere]">
            <bdi className="font-medium">{row.original.keyword}</bdi>
            <SavedSignals row={row.original} />
          </div>
        ),
      }),
      columnHelper.display({
        id: "writeArticle",
        header: () => "عملیات",
        enableSorting: false,
        meta: {
          headerClassName: "text-center w-32",
          cellClassName: "text-center w-32 whitespace-nowrap",
        },
        cell: ({ row }) => {
          const keyword = row.original.keyword.trim();
          if (keyword.length < 2 || keyword.length > 100)
            return (
              <span className="text-xs opacity-70">نیاز به ویرایش کلمه</span>
            );
          return (
            <Link
              className="btn btn-sm btn-soft btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 font-medium whitespace-nowrap focus-visible:outline-2"
              aria-label={"ساخت مقاله از " + keyword}
              to="/p/$projectId/content"
              params={{ projectId }}
              search={contentTopicSearch(keyword)}
              onClick={(event) => event.stopPropagation()}
            >
              <FilePenLine size={16} aria-hidden="true" />
              ساخت مقاله
            </Link>
          );
        },
      }),
      columnHelper.accessor("intent", {
        header: () => "هدف جست‌وجو",
        cell: ({ row }) => <SavedIntent row={row.original} />,
        enableSorting: false,
      }),
      columnHelper.accessor("searchVolume", {
        header: ({ column }) => (
          <SortableHeader
            column={column}
            label="حجم تخمینی"
            helpText="تعداد جست‌وجوی ماهانه در کشور انتخاب‌شده"
          />
        ),
        cell: ({ row }) => formatSavedKeywordNumber(row.original.searchVolume),
      }),
      columnHelper.accessor("cpc", {
        header: ({ column }) => (
          <SortableHeader
            column={column}
            label="هزینهٔ کلیک (CPC)"
            helpText="هزینهٔ تخمینی هر کلیک تبلیغاتی"
          />
        ),
        cell: ({ row }) => {
          const value = row.original.cpc;
          return <ClickCost usd={value} />;
        },
      }),
      columnHelper.accessor("competition", {
        header: ({ column }) => (
          <SortableHeader
            column={column}
            label="رقابت تبلیغاتی"
            helpText="رقابت تبلیغاتی بین صفر تا یک است. عدد بزرگ‌تر به معنی رقابت بیشتر تبلیغ‌دهندگان است."
          />
        ),
        cell: ({ row }) => {
          const value = row.original.competition;
          return value == null ? "-" : value.toFixed(2);
        },
      }),
      columnHelper.accessor("keywordDifficulty", {
        header: ({ column }) => (
          <SortableHeader
            column={column}
            label="سختی ارگانیک"
            helpText="برآورد دشواری رسیدن به ده نتیجهٔ اول گوگل از صفر تا صد است."
          />
        ),
        cell: ({ row }) => (
          <DifficultyBadge value={row.original.keywordDifficulty} />
        ),
      }),
      columnHelper.display({
        id: "tags",
        header: () => "برچسب‌ها",
        cell: ({ row }) => <TagList tags={row.original.tags} />,
        enableSorting: false,
        meta: { cellClassName: "min-w-40 max-w-64" },
      }),
      columnHelper.accessor("createdAt", {
        header: ({ column }) => (
          <SortableHeader column={column} label="زمان ذخیره" />
        ),
        cell: ({ row }) => (
          <span className="text-xs">
            {formatSavedKeywordDate(row.original.createdAt)}
          </span>
        ),
      }),
      columnHelper.accessor("fetchedAt", {
        header: ({ column }) => (
          <SortableHeader column={column} label="آخرین دریافت" />
        ),
        cell: ({ row }) => (
          <span className="text-xs text-base-content/55">
            {formatSavedKeywordDate(row.original.fetchedAt)}
          </span>
        ),
      }),
    ],
    [selectAnchorRef, projectId],
  );
  const table = useAppTable({
    data: rows,
    columns,
    state: {
      rowSelection,
      sorting,
      columnVisibility: {
        searchVolume: rows.some((r) => r.searchVolume != null),
        cpc: rows.some((r) => r.cpc != null),
        competition: rows.some((r) => r.competition != null),
        keywordDifficulty: rows.some((r) => r.keywordDifficulty != null),
        tags: rows.some((r) => r.tags.length),
        fetchedAt: rows.some((r) => r.fetchedAt != null),
      },
    },
    onRowSelectionChange,
    onSortingChange,
    getRowId: (row) => row.id,
    enableRowSelection: true,
    manualSorting: true,
  });

  return (
    <AppDataTable
      table={table}
      className="table table-sm"
      isLoading={isLoading}
      loading={<SavedKeywordsSkeleton />}
      empty={
        <SavedKeywordsEmptyState
          projectId={projectId}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={onClearFilters}
        />
      }
    />
  );
}

function TagList({ tags }: { tags: SavedKeywordRow["tags"] }) {
  if (tags.length === 0) {
    return <span className="text-base-content/35">-</span>;
  }
  return (
    <div className="flex flex-wrap gap-1">
      {tags.map((tag) => (
        <TagChip key={tag.id} tag={tag} size="xs" />
      ))}
    </div>
  );
}

function SavedKeywordsSkeleton() {
  return (
    <div className="space-y-3" aria-busy>
      <div className="skeleton h-4 w-48" />
      {Array.from({ length: 8 }).map((_, index) => (
        <div key={index} className="grid grid-cols-9 items-center gap-3">
          <div className="skeleton h-4" />
          <div className="skeleton col-span-2 h-4" />
          <div className="skeleton h-4" />
          <div className="skeleton h-4" />
          <div className="skeleton h-4" />
          <div className="skeleton h-4" />
          <div className="skeleton h-4" />
          <div className="skeleton h-4" />
        </div>
      ))}
    </div>
  );
}

function SavedKeywordsEmptyState({
  projectId,
  hasActiveFilters,
  onClearFilters,
}: {
  projectId: string;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
}) {
  return (
    <div className="py-12 text-center text-sm text-base-content/55">
      <Search className="mx-auto mb-2 size-8 opacity-40" />
      <p>
        {hasActiveFilters
          ? "کلمه‌ای با فیلترهای فعلی پیدا نشد."
          : "هنوز کلمه‌ای ندارید. از تحقیق کلمات کلیدی ذخیره کنید."}
      </p>
      {hasActiveFilters ? (
        <button
          type="button"
          className="btn btn-outline btn-sm mt-3"
          onClick={onClearFilters}
        >
          بازنشانی فیلترها
        </button>
      ) : (
        <Link
          to="/p/$projectId/keywords"
          params={{ projectId }}
          className="btn btn-primary btn-sm mt-3"
        >
          رفتن به تحقیق کلمات کلیدی
        </Link>
      )}
    </div>
  );
}
import { Link } from "@tanstack/react-router";
