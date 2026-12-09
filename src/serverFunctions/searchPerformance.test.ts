import { beforeEach, expect, it, vi } from "vitest";
import { GscApiError } from "@/server/lib/gscErrors";
import { buildSearchAnalyticsRequest } from "@/server/features/gsc/searchAnalytics";
import {
  exportSearchPerformanceTable,
  getSearchPerformanceReport,
  getSearchPerformanceTable,
} from "./searchPerformance";

const mocks = vi.hoisted(() => ({ getPerformance: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    middleware: () => ({
      validator: (schema: { parse: (data: unknown) => unknown }) => ({
        handler:
          (handler: (input: unknown) => unknown) =>
          ({ data }: { data: unknown }) =>
            handler({
              data: schema.parse(data),
              context: { projectId: "authorized-project" },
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
  await getSearchPerformanceTable({
    data: { ...data, dimension: "query", page: 2 },
  });
  await exportSearchPerformanceTable({ data: { ...data, dimension: "page" } });
  expect(mocks.getPerformance).toHaveBeenCalledTimes(6);
  for (const [input] of mocks.getPerformance.mock.calls) {
    const request = buildSearchAnalyticsRequest(input);
    const filters = request.dimensionFilterGroups?.[0]?.filters;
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
