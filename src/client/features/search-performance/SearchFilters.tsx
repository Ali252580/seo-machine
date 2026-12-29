import { PAGE_REGEX_MAX_LENGTH } from "@/types/schemas/search-performance";
import {
  ALL,
  DEVICE_OPTIONS,
  RANGE_OPTIONS,
  isDateRange,
  isDevice,
  type PerformanceState,
} from "./usePerformanceReport";
export function SearchFilters({ state }: { state: PerformanceState }) {
  const {
    range,
    setRange,
    device,
    setDevice,
    country,
    setCountry,
    showFilters,
    pageRegex,
    focusedPage,
    regexDraft,
    setRegexDraft,
    tab,
    setPage,
    reportQuery,
    report,
    countries,
    hasActiveFilters,
    suggestionsQuery,
    suggestions,
    tableQuery,
    tableData,
    tableRows,
    applyPageRegex,
    clearPageFilter,
    resetFilters,
  } = state;
  return (
    <div
      id="search-performance-filters"
      className={showFilters ? "space-y-4" : "hidden"}
    >
      <section
        aria-label="فیلترهای گزارش"
        className="flex flex-col gap-3 rounded-box border border-base-300 bg-base-100 p-4 sm:flex-row sm:flex-wrap sm:items-end"
      >
        <label className="grid gap-1 text-sm">
          دستگاه
          <select
            className="select select-bordered select-sm min-h-10 w-full sm:w-40"
            value={device}
            onChange={(event) => {
              setPage(1);
              setDevice(
                isDevice(event.target.value) ? event.target.value : ALL,
              );
            }}
            aria-label="فیلتر دستگاه"
          >
            <option value={ALL}>همه دستگاه‌ها</option>
            {DEVICE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          کشور
          <select
            className="select select-bordered select-sm min-h-10 w-full sm:w-40"
            value={country}
            onChange={(event) => {
              setPage(1);
              setCountry(event.target.value);
            }}
            aria-label="فیلتر کشور"
          >
            <option value={ALL}>همه کشورها</option>
            <option value="irn">ایران</option>
            {country !== ALL &&
              country !== "irn" &&
              !countries.some((row) => row.key === country) && (
                <option value={country}>{country.toUpperCase()}</option>
              )}
            {countries
              .filter((row) => row.key !== "irn")
              .map((row) => (
                <option key={row.key} value={row.key}>
                  {row.key.toUpperCase()}
                </option>
              ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          بازه زمانی
          <select
            className="select select-bordered select-sm min-h-10 w-full sm:w-40"
            value={range}
            onChange={(event) => {
              if (isDateRange(event.target.value)) {
                setPage(1);
                setRange(event.target.value);
              }
            }}
            aria-label="بازه زمانی"
          >
            {RANGE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        {hasActiveFilters && (
          <button
            type="button"
            className="btn btn-ghost btn-sm min-h-10"
            onClick={resetFilters}
          >
            بازنشانی همهٔ فیلترها
          </button>
        )}
        {reportQuery.isFetching && (
          <span role="status" className="text-sm text-base-content/70">
            در حال به‌روزرسانی گزارش…
          </span>
        )}
      </section>

      <details
        className="rounded-2xl border border-base-300 bg-base-100"
        open={!!pageRegex || undefined}
      >
        <summary className="cursor-pointer p-3 text-sm font-medium">
          فیلتر پیشرفتهٔ آدرس صفحات
        </summary>
        <form
          aria-label="تحلیل گروه صفحات با Regex"
          className="space-y-3 rounded-box border border-base-300 bg-base-100 p-4"
          onSubmit={(event) => {
            event.preventDefault();
            const expression = regexDraft.expression.trim();
            if (!expression) return;
            applyPageRegex({ ...regexDraft, expression });
          }}
        >
          {suggestions.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium">
                مسیرهای پیشنهادی از سرچ کنسول این سایت
              </p>
              <div className="flex flex-wrap gap-2">
                {suggestions.map(({ label, expression }) => (
                  <button
                    key={expression}
                    type="button"
                    className="btn btn-outline btn-sm h-auto min-h-8 max-w-full"
                    aria-pressed={
                      pageRegex?.expression === expression &&
                      pageRegex?.operator === "includingRegex" &&
                      !focusedPage
                    }
                    onClick={() =>
                      applyPageRegex({
                        operator: "includingRegex",
                        expression,
                      })
                    }
                  >
                    <bdi dir="ltr" className="wrap-anywhere">
                      {label}
                    </bdi>
                  </button>
                ))}
              </div>
            </div>
          )}
          {suggestionsQuery.data?.connected && suggestions.length === 0 && (
            <p className="text-sm text-base-content/70">
              در این گزارش مسیر مشترکی پیدا نشد.
            </p>
          )}
          <div className="grid items-end gap-3 md:grid-cols-[auto_minmax(0,1fr)_auto]">
            <label className="grid gap-1 text-sm">
              نوع تطبیق
              <select
                className="select select-bordered w-full"
                value={regexDraft.operator}
                onChange={(event) =>
                  setRegexDraft({
                    ...regexDraft,
                    operator:
                      event.target.value === "excludingRegex"
                        ? "excludingRegex"
                        : "includingRegex",
                  })
                }
              >
                <option value="includingRegex">فقط URLهای مطابق الگو</option>
                <option value="excludingRegex">حذف URLهای مطابق الگو</option>
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-sm">
              الگوی Regex نشانی صفحات
              <input
                dir="ltr"
                className="input input-bordered w-full font-mono"
                maxLength={PAGE_REGEX_MAX_LENGTH}
                value={regexDraft.expression}
                onChange={(event) =>
                  setRegexDraft({
                    ...regexDraft,
                    expression: event.target.value,
                  })
                }
                aria-describedby="page-regex-help"
                spellCheck={false}
                autoComplete="off"
              />
            </label>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!regexDraft.expression.trim()}
            >
              اعمال فیلتر
            </button>
          </div>
          <p
            id="page-regex-help"
            className="text-xs leading-6 text-base-content/70"
          >
            الگوی RE2 روی نشانی کامل صفحه اعمال می‌شود.
          </p>
          {pageRegex && !focusedPage && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-base-200 p-2 text-sm">
              <span>
                {pageRegex.operator === "includingRegex"
                  ? "فقط نشانی‌های مطابق"
                  : "با حذف نشانی‌های مطابق"}
              </span>
              <code dir="ltr" className="min-w-0 wrap-anywhere">
                {pageRegex.expression}
              </code>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={clearPageFilter}
              >
                پاک کردن فیلتر
              </button>
              {tab === "pages" && (
                <span role="status">
                  {reportQuery.isPending ||
                  (report?.connected && tableQuery.isPending) ? (
                    "در حال دریافت صفحه‌ها…"
                  ) : tableData?.connected && tableRows.length > 0 ? (
                    <a
                      className="link link-primary"
                      href="#search-performance-results"
                    >
                      دیدن صفحه‌های فیلترشده
                    </a>
                  ) : tableData?.connected ? (
                    "هیچ صفحه‌ای با این الگو و فیلترهای فعلی پیدا نشد."
                  ) : null}
                </span>
              )}
            </div>
          )}
        </form>
      </details>
    </div>
  );
}
