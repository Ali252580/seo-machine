export const defaultFilters = (country: string) => ({
  dateRange: "last_28_days" as const,
  ...(country === "ALL" ? {} : { country }),
});
export function positionTrend(previous: number, current: number) {
  if (!(previous > 0 && current > 0)) return null;
  const delta = Math.round((current - previous) * 10) / 10;
  return {
    delta: Math.abs(delta),
    direction: delta > 0 ? "down" : delta < 0 ? "up" : "flat",
  };
}
export function scopeMeta(
  property: string,
  filters: {
    country?: string;
    device?: string;
    pageRegex?: { operator: string; expression: string };
  },
  range: { startDate: string; endDate: string },
  received: number,
  limit: number,
) {
  return {
    source: "GSC",
    property,
    country: filters.country ?? "ALL",
    device: filters.device ?? "ALL",
    page: filters.pageRegex ?? null,
    type: "web",
    scope: "overall",
    dataState: "final",
    timezone: "America/Los_Angeles",
    start: range.startDate,
    end: range.endDate,
    fetchedAt: new Date().toISOString(),
    received,
    truncated: received >= limit,
    version: 1,
  } as const;
}
export function scopeLabel(scope: ReturnType<typeof scopeMeta>) {
  const country =
    scope.country === "irn"
      ? "ایران"
      : scope.country === "ALL"
        ? "همهٔ کشورها"
        : scope.country.toUpperCase();
  const device =
    (
      {
        ALL: "همهٔ دستگاه‌ها",
        MOBILE: "موبایل",
        DESKTOP: "رایانه",
        TABLET: "تبلت",
      } as Record<string, string>
    )[scope.device] ?? scope.device;
  return country + " · وب · " + device + " · دادهٔ نهایی";
}
