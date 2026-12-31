import { beforeEach, expect, it, vi } from "vitest";
import { saveSearchSnapshot } from "./SearchSnapshotService";
import { GscNotConnectedError } from "@/server/lib/gscErrors";

vi.mock("../../speed/summary", () => ({ projectSummary: async () => null }));
const mocks = vi.hoisted(() => ({
  getPerformance: vi.fn<(req: { filters: unknown[] }) => Promise<unknown>>(),
  findReportByTitle: vi.fn(),
  saveReport: vi.fn(),
  getReport: vi.fn(),
}));
vi.mock("@/server/features/gsc/services/GscService", async () => ({
  GscService: mocks,
  GscNotConnectedError: (await import("@/server/lib/gscErrors"))
    .GscNotConnectedError,
  isExpectedGrantFailure: () => false,
}));
vi.mock("@/server/features/reports/repositories/ReportRepository", () => ({
  ReportRepository: mocks,
}));
vi.mock("@/server/features/reports/services/ReportService", () => ({
  ReportService: mocks,
}));
const ctx = { projectId: "mine", userId: "me", organizationId: "org" };
beforeEach(() => {
  vi.resetAllMocks();
  mocks.getPerformance.mockResolvedValue({
    siteUrl: "site",
    rows: [{ clicks: 1, impressions: 4, ctr: 0.25, position: 8 }],
  });
  mocks.saveReport.mockResolvedValue({ reportId: "saved" });
});
it("saves a project-scoped snapshot using final web data from all three reads", async () => {
  expect(await saveSearchSnapshot(ctx, 7)).toEqual({
    state: "created",
    reportId: "saved",
  });
  expect(mocks.getPerformance).toHaveBeenCalledTimes(3);
  for (const [args] of mocks.getPerformance.mock.calls)
    expect(args).toMatchObject({
      projectId: "mine",
      type: "web",
      dataState: "final",
    });
  expect(mocks.saveReport).toHaveBeenCalledWith(
    expect.objectContaining({
      projectId: "mine",
      organizationId: "org",
      createdByUserId: "me",
    }),
  );
});
it("reopens a saved snapshot without overwriting its content or sharing state", async () => {
  mocks.findReportByTitle.mockResolvedValue({ id: "old" });
  mocks.getReport.mockResolvedValue({
    id: "old",
    skill: "search-performance",
    createdBy: "OpenSEO",
    summary: "سایت: site\ntext",
  });
  expect(await saveSearchSnapshot(ctx, 28)).toEqual({
    state: "existing",
    reportId: "old",
  });
  expect(mocks.saveReport).not.toHaveBeenCalled();
});
it("keeps the Iran report separate and applies its country to all three reads", async () => {
  await saveSearchSnapshot(ctx, 28, "irn");
  expect(mocks.getPerformance).toHaveBeenCalledTimes(3);
  for (const [args] of mocks.getPerformance.mock.calls) {
    expect(args.filters).toEqual([
      { dimension: "country", operator: "equals", expression: "irn" },
    ]);
  }
  expect(mocks.saveReport).toHaveBeenCalledWith(
    expect.objectContaining({
      title: expect.stringContaining("در ایران") as unknown,
    }),
  );
});
it("never saves on missing data, a disconnected property or a failed read", async () => {
  mocks.getPerformance.mockResolvedValueOnce({ siteUrl: "site", rows: [] });
  expect(await saveSearchSnapshot(ctx, 7)).toEqual({ state: "empty" });
  mocks.getPerformance.mockRejectedValueOnce(new GscNotConnectedError("mine"));
  expect(await saveSearchSnapshot(ctx, 7)).toEqual({ state: "connect" });
  mocks.getPerformance.mockRejectedValueOnce(new Error("network"));
  await expect(saveSearchSnapshot(ctx, 7)).rejects.toThrow("network");
  expect(mocks.saveReport).not.toHaveBeenCalled();
});
