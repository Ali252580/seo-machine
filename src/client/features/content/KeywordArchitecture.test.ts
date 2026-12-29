import type * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, vi, it } from "vitest";
import { KeywordArchitecture } from "./KeywordArchitecture";
const state = vi.hoisted(() => ({
  open: false,
  query: vi.fn<(options: { queryKey: unknown[] }) => unknown>(),
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof React>()),
  useState: (initial: unknown) => [
    initial === false ? state.open : initial,
    vi.fn(),
  ],
}));
vi.mock("@tanstack/react-router", () => ({ Link: () => "کلمات" }));
vi.mock("@tanstack/react-query", () => ({ useInfiniteQuery: state.query }));
vi.mock("@/serverFunctions/keywords", () => ({ getSavedKeywords: vi.fn() }));
vi.mock("@/client/features/saved-keywords/KeywordPlanBuilder", () => ({
  KeywordPlanBuilder: () => null,
}));
vi.mock("@/client/components/table/url", () => ({
  ExternalUrlCell: () => null,
}));

const render = (canManage: boolean) =>
  renderToStaticMarkup(
    createElement(KeywordArchitecture, {
      projectId: "mine",
      plans: [],
      domain: "site.test",
      inventory: [],
      clusters: [],
      canManage,
      onCreated: vi.fn(),
    }),
  );
it("loads only on demand, scopes by project, and shows a review action only for managers", () => {
  state.open = false;
  expect(render(true)).toContain("معماری پیشنهادی سایت");
  expect(state.query).not.toHaveBeenCalled();
  state.open = true;
  const rows = ["تراس سبز", "طراحی تراس سبز", "قیمت تراس سبز"].map(
    (keyword, i) => ({
      keyword,
      id: String(i),
      projectId: "mine",
      locationCode: 2364,
      languageCode: "fa",
    }),
  );
  state.query.mockReturnValue({
    data: { pages: [{ rows, totalCount: rows.length }] },
  });
  const html = render(true);
  expect(state.query.mock.calls[0][0].queryKey).toEqual([
    "savedKeywords",
    "mine",
    "architecture",
  ]);
  for (const row of rows) expect(html).toContain(row.keyword);
  expect(html).toContain("بازبینی و ساخت برنامه");
  expect(render(false)).not.toContain("بازبینی و ساخت برنامه");
});
