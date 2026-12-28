import { it, expect, vi } from "vitest";
import {
  previewByPage,
  clusteringEvidence,
  clusteringSummary,
  registerClusteringSources,
} from "./clusteringEvidence";
const api = vi.hoisted(() => ({
  getConnection: vi.fn(),
  getPerformance: vi.fn(),
  getSavedKeywords: vi.fn(),
}));
vi.mock("@/server/features/gsc/services/GscService", () => ({
  GscService: api,
}));
vi.mock("@/server/features/keywords/services/KeywordResearchService", () => ({
  KeywordResearchService: api,
}));
const siteUrl = "sc-domain:example.org";
it("collects verified query/page evidence with only two saved terms", async () => {
  api.getConnection.mockResolvedValue({ siteUrl });
  api.getSavedKeywords.mockResolvedValue({
    rows: [{ keyword: "a" }, { keyword: "b" }],
  });
  api.getPerformance.mockResolvedValue({
    siteUrl,
    rows: [
      { keys: ["تعمیر پکیج", "https://example.org/service"] },
      { keys: ["foreign", "https://other.org/page"] },
    ],
  });
  const data = await clusteringEvidence("project", "example.org");
  expect(api.getPerformance).toHaveBeenCalledWith(
    expect.objectContaining({
      projectId: "project",
      dimensions: ["query", "page"],
      dataState: "final",
      dateRange: "last_28_days",
    }),
  );
  expect(data.keywords).toEqual(["a", "b"]);
  expect(data.pairs).toHaveLength(1);
  expect(previewByPage(data)).toMatchObject({
    savedCount: 2,
    pages: [{ url: "https://example.org/service", terms: ["تعمیر پکیج"] }],
  });
  const used: string[] = [];
  const failures = new Set<string>();
  registerClusteringSources(data, used, failures);
  expect(used).toEqual([
    "list_saved_keywords",
    "get_search_console_performance",
  ]);
  expect(failures.size).toBe(0);
  expect(clusteringSummary(data)).toContain(
    "تعمیر پکیج ← https://example.org/service",
  );
});
it("rejects another property and distinguishes an empty dataset", async () => {
  api.getConnection.mockResolvedValue({ siteUrl: "sc-domain:other.org" });
  api.getSavedKeywords.mockResolvedValue({ rows: [] });
  const data = await clusteringEvidence("project", "example.org");
  expect(data.note).toContain("یکی نیست");
  expect(api.getPerformance).not.toHaveBeenCalled();
  expect(data.keywords).toEqual([]);
  expect(data.pairs).toEqual([]);
});

it("surfaces service queries even when the leading forty rows are domain sitelinks", async () => {
  api.getConnection.mockResolvedValue({ siteUrl });
  api.getSavedKeywords.mockResolvedValue({ rows: [] });
  api.getPerformance.mockResolvedValue({
    siteUrl,
    rows: [
      ...Array.from({ length: 50 }, (_, i) => ({
        keys: ["www.example.org", "https://example.org/" + i],
      })),
      { keys: ["تعمیر پکیج", "https://example.org/a"] },
      { keys: ["تعمیر پکیج", "https://example.org/b"] },
      { keys: ["نصب رادیاتور", "https://example.org/a"] },
    ],
  });
  const data = await clusteringEvidence("project", "example.org");
  expect(data.pairs.map((p) => p.query)).toEqual([
    "تعمیر پکیج",
    "نصب رادیاتور",
    "تعمیر پکیج",
    "www.example.org",
  ]);
  expect(previewByPage(data).queryCount).toBe(3);
});
