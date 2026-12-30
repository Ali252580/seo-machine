import { useSyncExternalStore } from "react";
import { flexRender, type Table, type Cell } from "@tanstack/react-table";
import { ArrowDown, ArrowUp } from "lucide-react";
import type { SavedKeywordRow } from "@/types/keywords";
const phone = "(max-width: 767px)";
function subscribe(onChange: () => void) {
  const viewport = window.matchMedia(phone);
  viewport.addEventListener("change", onChange);
  return () => viewport.removeEventListener("change", onChange);
}
export function useCompactKeywords() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(phone).matches,
    () => false,
  );
}
const labels: Record<string, string> = {
  keyword: "کلمهٔ کلیدی",
  intent: "هدف جست‌وجو",
  searchVolume: "حجم تخمینی",
  cpc: "هزینهٔ کلیک",
  competition: "رقابت تبلیغاتی",
  keywordDifficulty: "سختی ارگانیک",
  tags: "برچسب‌ها",
  createdAt: "زمان ذخیره",
  fetchedAt: "آخرین دریافت",
};
function render(cell?: Cell<SavedKeywordRow, unknown>) {
  return cell && flexRender(cell.column.columnDef.cell, cell.getContext());
}
export function SavedKeywordCards({
  table,
}: {
  table: Table<SavedKeywordRow>;
}) {
  const sortable = table
    .getVisibleLeafColumns()
    .filter((c) => c.getCanSort() && labels[c.id]);
  const sort = table.getState().sorting[0];
  const selected = sortable.find((c) => sort?.id === c.id);
  return (
    <div className="saved-compact-list min-w-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-y border-base-300 bg-base-200/50 p-3">
        <label className="flex items-center gap-2 text-sm min-h-11 cursor-pointer">
          <input
            type="checkbox"
            className="checkbox"
            aria-label="انتخاب همه ردیف‌ها"
            ref={(e) => {
              if (e)
                e.indeterminate =
                  table.getIsSomeRowsSelected() &&
                  !table.getIsAllRowsSelected();
            }}
            checked={table.getIsAllRowsSelected()}
            onChange={table.getToggleAllRowsSelectedHandler()}
          />
          انتخاب همه
        </label>
        <div className="flex min-w-0 flex-1 basis-52 items-center gap-1">
          <select
            aria-label="مرتب‌سازی بر اساس"
            className="select min-w-0 flex-1"
            value={selected?.id ?? ""}
            onChange={(e) =>
              sortable
                .find((c) => c.id === e.target.value)
                ?.toggleSorting(sort?.desc ?? false)
            }
          >
            <option value="" disabled>
              مرتب‌سازی
            </option>
            {sortable.map((col) => (
              <option key={col.id} value={col.id}>
                {labels[col.id]}
              </option>
            ))}
          </select>
          <button
            className="btn btn-square btn-ghost"
            disabled={!selected}
            type="button"
            aria-label={sort?.desc ? "مرتب‌سازی صعودی" : "مرتب‌سازی نزولی"}
            onClick={() => selected?.toggleSorting(!sort?.desc)}
          >
            {sort?.desc ? <ArrowDown size={18} /> : <ArrowUp size={18} />}
          </button>
        </div>
      </div>
      <ul className="divide-y divide-base-300">
        {table.getRowModel().rows.map((row) => {
          const cells = row.getVisibleCells();
          const lookup = (id: string) => cells.find((c) => c.column.id === id);
          const more = cells.filter(
            (c) =>
              !["select", "keyword", "writeArticle", "intent"].includes(
                c.column.id,
              ),
          );
          return (
            <li
              key={row.id}
              className={
                "space-y-2.5 px-3 py-4 " +
                (row.getIsSelected() ? "bg-primary/5" : "")
              }
            >
              <div className="flex items-start gap-2.5">
                <span className="pt-0.5">{render(lookup("select"))}</span>
                <div className="min-w-0 flex-1 text-[0.95rem] leading-7 [&>div]:!min-w-0 [&>div]:!max-w-full">
                  {render(lookup("keyword"))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-base-content/70">هدف جست‌وجو</span>
                {render(lookup("intent"))}
              </div>
              <div className="flex flex-wrap items-center gap-2 [&>button]:grow">
                {render(lookup("writeArticle"))}
                {more.length > 0 && (
                  <details className="group/meta min-w-0 open:w-full">
                    <summary className="cursor-pointer text-sm text-primary px-1">
                      جزئیات
                    </summary>
                    <dl className="space-y-2 rounded-xl bg-base-200/60 p-3">
                      {more.map((cell) => (
                        <div
                          key={cell.id}
                          className="flex flex-wrap items-center justify-between gap-2 text-sm"
                        >
                          <dt>{labels[cell.column.id] ?? cell.column.id}</dt>
                          <dd className="min-w-0">{render(cell)}</dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
