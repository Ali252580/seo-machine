type DateRange = { from: string; to: string };
export function AdminReportFilters({
  showDates,
  showSearch,
  draft,
  setDraft,
  setRange,
  searchLabel,
  search,
  onSearch,
}: {
  showDates: boolean;
  showSearch: boolean;
  draft: DateRange;
  setDraft: (d: DateRange) => void;
  setRange: (d: DateRange) => void;
  searchLabel: string;
  search: string;
  onSearch: (term: string) => void;
}) {
  return (
    <form
      className="admin-report-filters"
      onSubmit={(event) => {
        event.preventDefault();
        if (showDates) setRange(draft);
      }}
    >
      {showDates && (
        <>
          <label className="min-w-0 text-sm">
            از تاریخ (UTC)
            <input
              type="date"
              required
              className="input input-bordered mt-1 block w-full min-w-0"
              value={draft.from}
              max={draft.to}
              onChange={(event) =>
                setDraft({ ...draft, from: event.target.value })
              }
            />
          </label>
          <label className="min-w-0 text-sm">
            تا تاریخ (UTC)
            <input
              type="date"
              required
              className="input input-bordered mt-1 block w-full min-w-0"
              value={draft.to}
              min={draft.from}
              onChange={(event) =>
                setDraft({ ...draft, to: event.target.value })
              }
            />
          </label>
          <button className="btn btn-primary col-span-2" type="submit">
            اعمال بازه
          </button>
        </>
      )}
      {showSearch && (
        <label className="min-w-0 text-sm">
          <span className="block mb-1">جست‌وجو</span>
          <input
            aria-label={searchLabel}
            placeholder={searchLabel + "…"}
            type="search"
            className="input input-bordered block w-full min-w-0 rounded-xl"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
          />
        </label>
      )}
    </form>
  );
}
