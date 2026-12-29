import { beforeEach, expect, it, vi } from "vitest";
import { GscApiError, GscNotConnectedError } from "@/server/lib/gscErrors";
import { buildSearchAnalyticsRequest } from "@/server/features/gsc/searchAnalytics";
import {
  exportSearchPerformanceTable,
  getQueryInsights,
  getQuickWins,
  getSearchPagePriorities,
  getSearchPerformanceChanges,
  getSearchPerformanceReport,
  getSearchPerformanceTable,
} from "./searchPerformance";

const mocks = vi.hoisted(() => ({
  getPerformance: vi.fn<
    (
      input: Parameters<typeof buildSearchAnalyticsRequest>[0] & {
        projectId: string;
      },
    ) => Promise<unknown>
  >(),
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
      input.dimensions?.[0] !== "country",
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
      filters: arrayContaining([
        { dimension: "page", ...data.pageRegex },
        { dimension: "country", operator: "equals", expression: "irn" },
      ]),
    }),
  );
  expect(result).toMatchObject({
    status: "ready",
    pages: [{ sessions: 40, keyEvents: 5, action: stringContaining("لینک") }],
  });
  expect(
    await getSearchPagePriorities({ data: { ...data, country: "deu" } }),
  ).toEqual({ status: "unsupported" });
});

it("filters long queries before paging without dropping market or page filters", async () => {
  const item = {
    keys: ["هزینه ساخت روف گاردن روی پشت بام چقدر است", "https://example.ir/a"],
    impressions: 32,
    clicks: 0,
    position: 11,
    ctr: 0,
  };
  mocks.getPerformance.mockResolvedValueOnce({
    rows: [item, ...Array.from({ length: 999 }, () => ({ ...item, keys: [] }))],
  });
  const result = await getQueryInsights({
    data: { ...data, segment: "long", startRow: 1000 },
  });
  const args = mocks.getPerformance.mock.calls[0][0];
  expect(args.projectId).toBe("authorized-project");
  const request = buildSearchAnalyticsRequest(args);
  expect(request).toMatchObject({
    dimensions: ["query", "page"],
    startRow: 1000,
    rowLimit: 1000,
    dataState: "final",
  });
  expect(request.dimensionFilterGroups).toEqual([
    {
      groupType: "and",
      filters: arrayContaining([
        {
          dimension: "query",
          operator: "includingRegex",
          expression: "^(\\S+\\s+){7,}\\S+$",
        },
        { dimension: "country", operator: "equals", expression: "irn" },
        { dimension: "device", operator: "equals", expression: "MOBILE" },
        { dimension: "page", ...data.pageRegex },
      ]),
    },
  ]);
  expect(result.next).toBe(2000);
  expect(result.entries).toEqual([
    {
      query: item.keys[0],
      page: item.keys[1],
      impressions: 32,
      clicks: 0,
      position: 11,
    },
  ]);
});
it("requests unfiltered query/page pairs for the all segment", async () => {
  await getQueryInsights({ data: { ...data, segment: "all", startRow: 0 } });
  expect(mocks.getPerformance.mock.calls[0][0].filters).not.toContainEqual(
    expect.objectContaining({ dimension: "query" }),
  );
});

it("requests final project-scoped query/page data and preserves the actual property and range", async () => {
  const row = {
    keys: ["roof", "https://example.ir/"],
    position: 5,
    impressions: 400,
    clicks: 21,
  };
  mocks.getPerformance.mockResolvedValueOnce({
    rows: [row],
    siteUrl: "sc-domain:example.ir",
  });
  const result = await getQuickWins({
    data: {
      projectId: "untrusted",
      country: "irn",
      dateRange: "last_28_days",
      startRow: 1000,
    },
  });
  const args = mocks.getPerformance.mock.calls[0][0];
  expect(args).toMatchObject({
    projectId: "authorized-project",
    dimensions: ["query", "page"],
    filters: [{ dimension: "country", operator: "equals", expression: "irn" }],
    startRow: 1000,
    dataState: "final",
  });
  expect(result).toMatchObject({
    connected: true,
    siteUrl: "sc-domain:example.ir",
    range: { startDate: args.startDate, endDate: args.endDate },
    entries: [
      {
        query: "roof",
        page: row.keys[1],
        position: 5,
        clicks: 21,
        impressions: 400,
      },
    ],
    next: null,
  });
  if (!args.endDate || !args.startDate) throw Error("Missing range");
  expect(Date.parse(args.endDate) - Date.parse(args.startDate)).toBe(
    27 * 86400000,
  );
});
it("distinguishes no connection, empty results and upstream errors", async () => {
  const run = () =>
    getQuickWins({
      data: {
        projectId: "authorized-project",
        dateRange: "last_7_days",
        startRow: 0,
      },
    });
  mocks.getPerformance.mockRejectedValueOnce(
    new GscNotConnectedError("authorized-project"),
  );
  expect(await run()).toEqual({ connected: false });
  expect(await run()).toMatchObject({ connected: true, entries: [] });
  mocks.getPerformance.mockRejectedValueOnce(new GscApiError(429, "limited"));
  await expect(run()).rejects.toThrow("limited");
});

function arrayContaining(value: unknown[]): unknown {
  return expect.arrayContaining(value);
}

function stringContaining(value: string): unknown {
  return expect.stringContaining(value);
}
