import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { SAVED_KEYWORD_PAGE_SIZES } from "./savedKeywordsUtils";

export function SavedKeywordsPagination({
  page,
  pageSize,
  totalCount,
  isLoading,
  onPageChange,
  onPageSizeChange,
}: {
  page: number;
  pageSize: (typeof SAVED_KEYWORD_PAGE_SIZES)[number];
  totalCount: number;
  isLoading: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (
    pageSize: (typeof SAVED_KEYWORD_PAGE_SIZES)[number],
  ) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const start = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(totalCount, page * pageSize);

  return (
    <div className="flex flex-col gap-3 border-t border-base-300 px-4 py-3 flex-wrap lg:flex-row lg:items-center lg:justify-between">
      <div className="flex items-center gap-2 text-sm tabular-nums text-base-content/70">
        <span>
          {start.toLocaleString("fa-IR")} تا {end.toLocaleString("fa-IR")} از{" "}
          {totalCount.toLocaleString("fa-IR")}
        </span>
        {isLoading ? <Loader2 className="size-3.5 animate-spin" /> : null}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <label className="flex items-center gap-2 text-sm text-base-content/70">
          <span className="whitespace-nowrap">ردیف در صفحه</span>
          <select
            className="select select-bordered select-sm min-h-11 w-24"
            value={pageSize}
            onChange={(event) =>
              onPageSizeChange(parsePageSize(event.target.value))
            }
          >
            {SAVED_KEYWORD_PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {size.toLocaleString("fa-IR")}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center flex-wrap justify-between gap-2 max-sm:w-full">
          <span className="whitespace-nowrap text-sm tabular-nums text-base-content/70">
            صفحهٔ {page.toLocaleString("fa-IR")} از{" "}
            {totalPages.toLocaleString("fa-IR")}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="btn btn-ghost btn-sm btn-square min-h-11 min-w-11"
              disabled={page <= 1 || isLoading}
              onClick={() => onPageChange(page - 1)}
              aria-label="صفحه قبل"
            >
              <ChevronRight className="size-4" />
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm btn-square min-h-11 min-w-11"
              disabled={page >= totalPages || isLoading}
              onClick={() => onPageChange(page + 1)}
              aria-label="صفحه بعد"
            >
              <ChevronLeft className="size-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function parsePageSize(
  value: string,
): (typeof SAVED_KEYWORD_PAGE_SIZES)[number] {
  const parsed = Number(value);
  return SAVED_KEYWORD_PAGE_SIZES.find((size) => size === parsed) ?? 50;
}
