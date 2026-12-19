import { beforeEach, expect, it, vi } from "vitest";
import { GscApiError } from "@/server/lib/gscErrors";
import { buildSearchAnalyticsRequest } from "@/server/features/gsc/searchAnalytics";
import {
  exportSearchPerformanceTable,
  getSearchPagePriorities,
  getSearchPerformanceChanges,
  getSearchPerformanceReport,
  getSearchPerformanceTable,
} from "./searchPerformance";

const mocks = vi.hoisted(() => ({
  getPerformance: vi.fn(),
  getOpportunities: vi.fn(),
}));
vi.mock("@/server/features/ga4/services/SearchOpportunityService", () => ({
  SearchOpportunityService: mocks,
}));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    middleware: () => ({
      validator: (schema: { parse: (data: unknown) => unknown }) => ({
        handler:
          (handler: (input: unknown) => unknown) =>
          ({ data }: { data: unknown }) =>
            handler({
              data: schema.parse(data),
              context: {
                projectId: "authorized-project",
                project: { domain: "example.ir" },
              },
            }),
      }),
    }),
  }),
}));
vi.mock("@/serverFunctions/middleware", () => ({ requireProjectContext: [] }));
vi.mock("@/server/lib/scrape", () => ({ readPages: vi.fn() }));
vi.mock("@/server/features/gsc/services/GscService", async () => ({
  GscService: mocks,
  GscNotConnectedError: (await import("@/server/lib/gscErrors"))
    .GscNotConnectedError,
  isExpectedGrantFailure: () => false,
}));

const data = {
  projectId: "authorized-project",
  device: "MOBILE",
  country: "irn",
  pageRegex: { operator: "excludingRegex", expression: "/(blog|news)(/|$)" },
} as const;

beforeEach(() => {
  mocks.getPerformance.mockReset();
  mocks.getPerformance.mockResolvedValue({ rows: [] });
});

it("applies the same page filter to both periods, tables, opportunities and export", async () => {
  await getSearchPerformanceReport({ data });
  await getSearchPerformanceChanges({ data: { ...data, dimension: "page" } });
  await getSearchPerformanceTable({
    data: { ...data, dimension: "query", page: 2 },
  });
  await exportSearchPerformanceTable({ data: { ...data, dimension: "page" } });
  expect(mocks.getPerformance).toHaveBeenCalledTimes(8);
  for (const [input] of mocks.getPerformance.mock.calls) {
    const request = buildSearchAnalyticsRequest(input);
    const filters = request.dimensionFilterGroups?.[0]?.filters;
    expect(request.dataState).toBe("final");
    expect(filters).toContainEqual({ dimension: "page", ...data.pageRegex });
    expect(filters).toContainEqual({
      dimension: "device",
      operator: "equals",
      expression: "MOBILE",
    });
    expect(filters?.some((filter) => filter.dimension === "country")).toBe(
      input.dimensions[0] !== "country",
    );
  }
});

it("compares queries for the selected URL under the same date and market filters", async () => {
  const dimensions = ["query"];
  const siteUrl = "sc-domain:example.org";
  const query = { keys: ["آبیاری بام سبز"], impressions: 140, position: 5 };
  mocks.getPerformance
    .mockResolvedValueOnce({
      siteUrl,
      rows: [{ ...query, clicks: 10, ctr: 10 / 140 }],
    })
    .mockResolvedValueOnce({
      siteUrl,
      rows: [{ ...query, clicks: 25, ctr: 25 / 140 }],
    });
  const pageRegex = {
    operator: "includingRegex",
    expression: String.raw`^https://example\.org/garden\?x=1$`,
  } as const;
  const result = await getSearchPerformanceChanges({
    data: { ...data, dimension: "query", pageRegex },
  });
  expect(result).toMatchObject({
    connected: true,
    dimension: "query",
    groups: { losses: [{ key: "آبیاری بام سبز", clickChange: -15 }] },
  });
  if (!result.connected) throw new Error("comparison did not load");
  for (const [index, period] of [
    result.periods.current,
    result.periods.previous,
  ].entries()) {
    expect(mocks.getPerformance).toHaveBeenNthCalledWith(index + 1, {
      ...period,
      projectId: data.projectId,
      dimensions,
      dataState: "final",
      rowLimit: result.rowLimit,
      filters: [
        { dimension: "device", operator: "equals", expression: "MOBILE" },
        { dimension: "page", ...pageRegex },
        { dimension: "country", operator: "equals", expression: "irn" },
      ],
    });
  }
});

it("distinguishes a rejected Regex from a missing Google connection", async () => {
  mocks.getPerformance.mockRejectedValue(new GscApiError(400, "Invalid RE2"));
  await expect(getSearchPerformanceReport({ data })).resolves.toEqual({
    connected: false,
    invalidPageRegex: true,
  });
  await expect(
    getSearchPerformanceReport({ data: { projectId: data.projectId } }),
  ).rejects.toThrow("Invalid RE2");
});
it("joins only this project and Google organic sessions with matching filters", async () => {
  mocks.getOpportunities.mockResolvedValueOnce({
    rows: [
      {
        page: "https://example.ir/service",
        impressions: 400,
        clicks: 6,
        position: 11,
        ga4: { sessions: 40, keyEvents: 5, engagementRate: 0.6 },
      },
      { page: "https://example.ir/other", ga4: null },
    ],
    scoring: { scoreDataLimited: false },
    truncated: { gsc: false, ga4: false },
  });
  const result = await getSearchPagePriorities({
    data: { ...data, projectId: "untrusted" },
  });
  expect(mocks.getOpportunities).toHaveBeenCalledWith(
    expect.objectContaining({
      projectId: "authorized-project",
      domain: "example.ir",
      googleSearch: { device: "MOBILE", countryId: "IR" },
      filters: expect.arrayContaining([
        { dimension: "page", ...data.pageRegex },
        { dimension: "country", operator: "equals", expression: "irn" },
      ]),
    }),
  );
  expect(result).toMatchObject({
    status: "ready",
    pages: [
      { sessions: 40, keyEvents: 5, action: expect.stringContaining("لینک") },
    ],
  });
  expect(
    await getSearchPagePriorities({ data: { ...data, country: "deu" } }),
  ).toEqual({ status: "unsupported" });
});
