import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { it, expect, vi } from "vitest";
import { SearchAlerts } from "./SearchAlerts";

const query = vi.hoisted(() =>
  vi.fn<(options: { queryKey: unknown[] }) => unknown>(),
);
vi.mock("@tanstack/react-query", () => ({ useQuery: query }));
vi.mock("@/serverFunctions/searchMonitor", () => ({
  getSearchMonitor: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({ Link: "a" }));

function render(status: string, compact = false) {
  query.mockReturnValue({
    data: {
      status,
      checkedAt: "2026-03-16T04:05:00Z",
      snapshot: {
        start: "2026-03-08",
        end: "2026-03-14",
        previousStart: "2026-03-01",
        previousEnd: "2026-03-07",
        compared: 12,
        signals: [
          { kind: "clicks", query: null, before: 100, after: 60 },
          ...["باغ بام", "تراس", "سوم", "چهارم"].map((phrase) => ({
            kind: "position",
            query: phrase,
            before: 4,
            after: 9,
          })),
        ],
      },
    },
  });
  return renderToStaticMarkup(
    createElement(SearchAlerts, { projectId: "my-project", compact }),
  );
}
it("shows a compact summary with a link and keeps full details on the search page", () => {
  const summary = render("ok", true);
  expect(summary).toContain("گزارش کامل");
  expect(summary).toContain("۴۰٪ کاهش");
  expect(summary).toContain("۵ رتبه افت");
  expect(summary).not.toContain("چهارم");
  expect(render("ok")).toContain("چهارم");
  expect(query.mock.calls[0][0].queryKey).toEqual([
    "dashboardGscReport",
    "my-project",
    "monitor",
  ]);
});
it("distinguishes a stale snapshot from a fresh alert when Google cannot be reached", () => {
  const html = render("access");
  expect(html).toContain("دسترسی گوگل");
  expect(html).toContain("آخرین گزارش معتبر");
});
