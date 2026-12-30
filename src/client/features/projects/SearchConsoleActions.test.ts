import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { SearchConsoleActions } from "./SearchConsoleActions";

vi.mock("@/serverFunctions/automation", () => ({
  getProjectAutomation: vi.fn(),
}));
vi.mock("@/serverFunctions/searchPerformance", () => ({
  getSearchPerformanceChanges: vi.fn(),
}));
vi.mock("./AutomationCalendar", () => ({
  useSources: () => ({ data: { critical: [] } }),
}));
vi.mock("./DecisionActions", () => ({
  DecisionActions: ({ id }: { id: string }) => createElement("span", null, id),
}));
vi.mock("@/client/components/table/url", () => ({
  ExternalUrlCell: ({ value }: { value: string }) =>
    createElement("a", null, value),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: ReactNode }) =>
    createElement("a", null, children),
}));
const query = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-query", () => ({ useQuery: query }));
function render(report: unknown, canManage = true) {
  query
    .mockReturnValueOnce({ data: report })
    .mockReturnValueOnce({ data: { canManage } });
  return renderToStaticMarkup(
    createElement(SearchConsoleActions, { projectId: "demo" }),
  );
}
const row = (page: string, clicks: number) => ({
  key: "https://example.org/" + page,
  current: { clicks: 11, impressions: 100, ctr: 0.11, position: 2.6 },
  previous: { clicks, impressions: 100, ctr: clicks / 100, position: 2.4 },
  clickChange: 11 - clicks,
});
const report = {
  connected: true,
  scope: { snapshotId: "snapshot", truncated: true },
  periods: {
    previous: { startDate: "2026-01-01", endDate: "2026-01-28" },
    current: { startDate: "2026-01-29", endDate: "2026-02-25" },
  },
  refs: ["ref-increase", "ref-monitor", "ref-action"],
  groups: {
    sample: { union: 3, common: 3, currentOnly: 0, previousOnly: 0 },
    losses: [row("increase", 10), row("monitor", 12), row("action", 25)],
  },
};
it("compares both periods and preserves the original reference of eligible rows", () => {
  const body = render(report);
  expect(body.match(/<table /g)).toHaveLength(2);
  for (const word of [
    "دورهٔ قبل",
    "دورهٔ اخیر",
    "۱۱٫۰٪",
    "فقط پایش",
    "حفظ رتبه",
    "ref-action",
    "سقف نمونه پر شده",
  ])
    expect(body).toContain(word);
  for (const word of ["ref-monitor", "example.org/increase", "ref-increase"])
    expect(body).not.toContain(word);
  expect(render(report, false)).not.toContain("ref-action");
});
it("keeps missing connections and empty results distinct", () => {
  expect(render({ connected: false })).toContain("برای اتصال سرچ کنسول");
  expect(
    render({ ...report, groups: { ...report.groups, losses: [] } }),
  ).toContain("افت کلیکی برای نمایش پیدا نشد");
});
