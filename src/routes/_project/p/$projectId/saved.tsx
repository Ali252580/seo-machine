import { WorkspaceTitle } from "@/client/components/WorkspaceTitle";
import { PublicIdeas } from "@/client/features/keywords/page/PublicIdeas";
import { SignalNote } from "@/client/features/saved-keywords/SavedSignals";
import {
  KeywordViewSwitch,
  SavedKeywordTopics,
} from "@/client/features/saved-keywords/SavedKeywordTopics";
import { copyTextToClipboard } from "@/client/lib/clipboard";
import { KeywordPlanBuilder } from "@/client/features/saved-keywords/KeywordPlanBuilder";
import { useKeywordPlans } from "@/client/features/content/KeywordPlans";
import type { SavedKeywordRow } from "@/types/keywords";
import { SavedPlanHeader } from "@/client/features/saved-keywords/SavedPlanHeader";
import { useSavedKeywordActions } from "@/client/features/saved-keywords/useSavedKeywordActions";
import { useNavigate, createFileRoute } from "@tanstack/react-router";
// Aliased: `SavedKeywordsPage` has a local `sort` const (the saved-keyword
// sort key) that would otherwise shadow this import at the call site.
import { sort as sortArray } from "remeda";
import { useQuery } from "@tanstack/react-query";
import type {
  OnChangeFn,
  RowSelectionState,
  SortingState,
} from "@tanstack/react-table";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { SavedKeywordsBulkActionBar } from "@/client/features/saved-keywords/SavedKeywordsBulkActionBar";
import { SavedKeywordsBulkTagsModal } from "@/client/features/saved-keywords/SavedKeywordsBulkTagsModal";
import { SavedKeywordsFilters } from "@/client/features/saved-keywords/SavedKeywordsFilters";
import { SavedKeywordsHeader } from "@/client/features/saved-keywords/SavedKeywordsHeader";
import {
  DeleteSavedKeywordsModal,
  RemoveSavedKeywordsError,
} from "@/client/features/saved-keywords/SavedKeywordsModals";
import { SavedKeywordsPagination } from "@/client/features/saved-keywords/SavedKeywordsPagination";
import { SavedKeywordsStatus } from "@/client/features/saved-keywords/SavedKeywordsStatus";
import { SavedKeywordsTable } from "@/client/features/saved-keywords/SavedKeywordsTable";
import { compileSavedKeywordsFilters } from "@/client/features/saved-keywords/savedKeywordsFilterTypes";
import {
  toSavedKeywordSort,
  type SAVED_KEYWORD_PAGE_SIZES,
} from "@/client/features/saved-keywords/savedKeywordsUtils";
import { useSavedKeywordsExport } from "@/client/features/saved-keywords/useSavedKeywordsExport";
import { useSavedKeywordsFilters } from "@/client/features/saved-keywords/useSavedKeywordsFilters";
import { useTagManage } from "@/client/features/saved-keywords/useTagManage";
import { keepPreviousProjectData } from "@/client/lib/project-query";
import { getSavedKeywords } from "@/serverFunctions/keywords";
import type { SavedKeywordTag } from "@/types/keywords";

export const Route = createFileRoute("/_project/p/$projectId/saved")({
  component: SavedKeywordsRoute,
});

const FILTER_DEBOUNCE_MS = 350;

function SavedKeywordsRoute() {
  const { projectId } = Route.useParams();
  return <SavedKeywordsPage key={projectId} projectId={projectId} />;
}

function tagsForRows(selectedRows: SavedKeywordRow[]) {
  const map = new Map<string, SavedKeywordTag>();
  for (const row of selectedRows) {
    for (const tag of row.tags) {
      if (!map.has(tag.id)) map.set(tag.id, tag);
    }
  }
  return sortArray([...map.values()], (a, b) =>
    a.normalizedName.localeCompare(b.normalizedName),
  );
}
function SavedKeywordsPage({ projectId }: { projectId: string }) {
  const navigate = useNavigate();
  const plans = useKeywordPlans(projectId);
  const [planning, setPlanning] = useState<SavedKeywordRow[] | null>(null);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  const [grouped, setGrouped] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] =
    useState<(typeof SAVED_KEYWORD_PAGE_SIZES)[number]>(50);
  const [sorting, setSorting] = useState<SortingState>([
    { id: "createdAt", desc: true },
  ]);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const {
    removeError,
    showConfirm,
    setShowConfirm,
    showTagModal,
    setShowTagModal,
    removeMutation,
    tagMutation,
    refreshMetricsMutation,
  } = useSavedKeywordActions(projectId, () => setRowSelection({}));
  const filters = useSavedKeywordsFilters();
  const [committedFilterValues, setCommittedFilterValues] = useState(
    filters.values,
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setCommittedFilterValues(filters.values);
      setPage(1);
    }, FILTER_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [filters.values]);

  const appliedFilters = useMemo(
    () => compileSavedKeywordsFilters(committedFilterValues),
    [committedFilterValues],
  );

  const sortState = sorting[0];
  const sort = toSavedKeywordSort(sortState?.id);
  const order: "asc" | "desc" = sortState
    ? sortState.desc
      ? "desc"
      : "asc"
    : "desc";
  const tagFilterKey = selectedTagIds.join("|");
  const hasActiveFilters =
    filters.activeFilterCount > 0 || selectedTagIds.length > 0;

  const queryInput = useMemo(
    () => ({
      projectId,
      ...appliedFilters,
      tagIds: selectedTagIds.length > 0 ? selectedTagIds : undefined,
      topicView: grouped,
      page,
      pageSize,
      sort,
      order,
    }),
    [
      appliedFilters,
      grouped,
      order,
      page,
      pageSize,
      projectId,
      selectedTagIds,
      sort,
    ],
  );

  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["savedKeywords", projectId, grouped, queryInput],
    queryFn: () => getSavedKeywords({ data: queryInput }),
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === grouped
        ? keepPreviousProjectData(projectId, previous, previousQuery)
        : undefined,
  });

  const savedKeywords = data?.rows ?? [];
  const availableTags = data?.tags ?? [];
  const totalCount = data?.totalCount ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const selectedRows = savedKeywords.filter((row) => rowSelection[row.id]);
  const selectedIds = selectedRows.map((row) => row.id);
  const selectedCount = selectedIds.length;
  const startPlan = () => {
    if (!selectedCount || selectedCount > 50) {
      toast.error("از یک تا ۵۰ عبارت هم‌موضوع انتخاب کنید.");
      return;
    }
    if (!isFetching) setPlanning(selectedRows);
  };

  const selectedRowTags = tagsForRows(selectedRows);

  useEffect(() => {
    setRowSelection({});
  }, [projectId, page, pageSize, appliedFilters, tagFilterKey, sort, order]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const tagManage = useTagManage(projectId);
  const exporter = useSavedKeywordsExport({
    projectId,
    appliedFilters,
    selectedTagIds,
    sort,
    order,
  });

  const handleSortingChange: OnChangeFn<SortingState> = (updater) => {
    setSorting((current) =>
      typeof updater === "function" ? updater(current) : updater,
    );
    setPage(1);
  };

  const handleDeleteTag = async (tagId: string) => {
    const ok = await tagManage.deleteTag(tagId);
    if (ok) {
      setSelectedTagIds((current) => current.filter((id) => id !== tagId));
    }
  };

  const handleClearAllFilters = () => {
    filters.resetFilters();
    setSelectedTagIds([]);
    setPage(1);
  };

  if (isError) {
    return (
      <main className="p-4 md:p-6" dir="rtl">
        <WorkspaceTitle kind="saved">کلمات ذخیره‌شده</WorkspaceTitle>
        <div role="alert" className="alert alert-error">
          <span>دریافت کلمات ناموفق بود. دوباره تلاش کنید.</span>
          <button
            type="button"
            className="btn btn-sm"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            تلاش دوباره
          </button>
        </div>
      </main>
    );
  }

  return (
    <div className="overflow-auto px-4 py-4 pb-24 md:px-6 md:pb-8">
      <div className="mx-auto max-w-6xl space-y-4">
        <SavedKeywordsHeader
          totalCount={totalCount}
          exporting={exporter.exporting}
          metricsRefreshing={refreshMetricsMutation.isPending}
          onExportCsv={() => void exporter.exportFilteredCsv()}
          onExportSheets={() => void exporter.exportFilteredSheets()}
          onRefreshMetrics={() => refreshMetricsMutation.mutate()}
        />

        <SavedPlanHeader
          projectId={projectId}
          plans={plans}
          selectedCount={selectedCount}
          isFetching={isFetching}
          startPlan={startPlan}
        />
        {planning && (
          <KeywordPlanBuilder
            projectId={projectId}
            rows={planning}
            onClose={() => setPlanning(null)}
            onCreated={(plan) => {
              setPlanning(null);
              setRowSelection({});
              void navigate({
                to: "/p/$projectId/clusters",
                params: { projectId },
                search: { plan },
              });
            }}
          />
        )}
        <div className="overflow-hidden rounded-lg border border-base-300 bg-base-100">
          <SavedKeywordsFilters
            filtersForm={filters.filtersForm}
            activeFilterCount={filters.activeFilterCount}
            showFilters={showFilters}
            onToggleFilters={() => setShowFilters((v) => !v)}
            onResetAllFilters={handleClearAllFilters}
            availableTags={availableTags}
            selectedTagIds={selectedTagIds}
            busyTagIds={tagManage.busyTagIds}
            onToggleTagFilter={(tagId) => {
              setSelectedTagIds((current) =>
                current.includes(tagId)
                  ? current.filter((id) => id !== tagId)
                  : [...current, tagId],
              );
              setPage(1);
            }}
            onClearTagSelection={() => {
              setSelectedTagIds([]);
              setPage(1);
            }}
            onUpdateTag={(input) => void tagManage.updateTag(input)}
            onDeleteTag={(tagId) => void handleDeleteTag(tagId)}
          />

          <div className="space-y-3 p-4">
            {removeError ? (
              <RemoveSavedKeywordsError message={removeError} />
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <KeywordViewSwitch
                grouped={grouped}
                change={(next) => {
                  if (grouped === next) return;
                  setGrouped(next);
                  setPage(1);
                  if (totalCount > pageSize) setRowSelection({});
                }}
              />
              {!isLoading && (
                <SavedKeywordsStatus
                  totalCount={totalCount}
                  isFetching={isFetching && !isLoading}
                />
              )}
            </div>
            {!isFetching && (
              <PublicIdeas
                projectId={projectId}
                terms={selectedRows.map((r) => r.keyword)}
              />
            )}
            {!isLoading && <SignalNote rows={savedKeywords} />}
            {grouped && !isLoading && savedKeywords.length ? (
              <SavedKeywordTopics
                key={JSON.stringify(queryInput)}
                rows={savedKeywords}
                selection={rowSelection}
                setSelection={setRowSelection}
                busy={isFetching}
              />
            ) : (
              <SavedKeywordsTable
                projectId={projectId}
                rows={savedKeywords}
                rowSelection={rowSelection}
                sorting={sorting}
                isLoading={isLoading}
                hasActiveFilters={hasActiveFilters}
                onClearFilters={handleClearAllFilters}
                onRowSelectionChange={setRowSelection}
                onSortingChange={handleSortingChange}
              />
            )}
          </div>

          {!grouped && totalCount > 0 && (
            <SavedKeywordsPagination
              page={page}
              pageSize={pageSize}
              totalCount={totalCount}
              isLoading={isFetching}
              onPageChange={setPage}
              onPageSizeChange={(nextPageSize) => {
                setPageSize(nextPageSize);
                setPage(1);
              }}
            />
          )}
        </div>

        <SavedKeywordsBulkActionBar
          onPlan={plans.data?.canManage && !isFetching ? startPlan : undefined}
          selectedCount={selectedCount}
          exportingSelection={exporter.exportingSelection}
          onCopy={async () => {
            if (
              !(await copyTextToClipboard(
                selectedRows.map((row) => row.keyword).join("\n"),
              ))
            )
              return;
            toast.success(
              `${selectedCount.toLocaleString("fa-IR")} کلمه کپی شد.`,
            );
          }}
          onOpenTags={() => setShowTagModal(true)}
          onExportCsv={() => exporter.exportSelectionCsv(selectedRows)}
          onExportSheets={() =>
            void exporter.exportSelectionSheets(selectedRows)
          }
          onDelete={() => setShowConfirm(true)}
          onClear={() => setRowSelection({})}
        />

        {showConfirm ? (
          <DeleteSavedKeywordsModal
            selectedCount={selectedCount}
            isPending={removeMutation.isPending}
            onClose={() => setShowConfirm(false)}
            onConfirm={() => removeMutation.mutate(selectedIds)}
          />
        ) : null}

        {showTagModal ? (
          <SavedKeywordsBulkTagsModal
            availableTags={availableTags}
            selectedCount={selectedCount}
            selectedRowTags={selectedRowTags}
            isPending={tagMutation.isPending}
            onClose={() => setShowTagModal(false)}
            onApply={({ addTags, removeTagIds }) =>
              tagMutation.mutate({
                savedKeywordIds: selectedIds,
                addTags,
                removeTagIds,
              })
            }
          />
        ) : null}
      </div>
    </div>
  );
}
