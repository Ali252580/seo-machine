import { it, expect, vi, beforeEach } from "vitest";
import { propose, decide, verify, record } from "@/shared/seoFix";
import { inspectedPlans } from "./seoWorkflow";
import { checkFix, nextCheck, periods } from "./fixMonitor";
const { read, query } = vi.hoisted(() => ({ read: vi.fn(), query: vi.fn() }));
vi.mock("@/server/lib/scrape", () => ({ readPages: read }));
vi.mock("../gsc/services/GscService", () => ({
  GscService: { getPerformance: query },
}));
const now = "2026-10-10T12:00:00.000Z";
const original = "این یک بند آزمایشی برای بررسی سازگاری متن قبلی با سایت است.";
const replacement = "این بند تازه برای بررسی متن صفحه نوشته شده است.";
const page = { url: "https://example.com/بام/", title: "بام", text: original };
const candidate = {
  id: "p",
  title: "بام",
  skill: "seo-coach" as const,
  action: "review",
  page: new URL(page.url).href,
  evidence: "e",
};
const plan = {
  id: "p",
  decision: "improve",
  rationale: "a",
  steps: ["b"],
  suggestedTitle: "بام سبز",
  outline: [],
  successMeasure: "c",
  rewrite: { original, replacement },
};
const item = inspectedPlans(JSON.stringify([plan]), [candidate], [page])!
  .items[0];
const fix = propose(item, now, "id")!;
const draft = decide(fix, "approve", "owner", now, page);
const live = { ...page, title: plan.suggestedTitle, text: replacement };
const tracking = verify(draft, live, now);
const metric = { clicks: 0, impressions: 4, ctr: 0, position: 10 };
const response = { siteUrl: "sc-domain:example.com", rows: [metric] };
beforeEach(() => {
  read.mockReset().mockResolvedValue({ pages: [live] });
  query.mockReset().mockResolvedValue(response);
});
it("requires inspected evidence and rejects edits to a different project", () => {
  const other = inspectedPlans(
    JSON.stringify([plan]),
    [candidate],
    [{ ...page, url: "https://other.example/" }],
  )!;
  expect(propose(other.items[0], now, "id")).toBeNull();
  expect(
    propose({ ...item, plan: { ...plan, decision: "keep" } }, now, "id"),
  ).toBeNull();
  expect(
    inspectedPlans(
      JSON.stringify([plan]),
      [candidate],
      [{ ...page, text: "new" }],
    )?.items[0].plan.rewrite,
  ).toBeNull();
});
it("approves only the displayed patch and never starts the clock on a draft", () => {
  expect(fix.draft).toBeUndefined();
  expect(draft.draft).toBe(plan.suggestedTitle + "\n\n" + replacement);
  expect(verify(draft, page, now).verified).toBeUndefined();
  expect(
    verify(draft, { ...live, text: original }, now).verified,
  ).toBeUndefined();
  expect(tracking.verified).toBe(now);
  expect(
    decide(fix, "approve", "owner", now, { ...page, text: "different" }).state,
  ).toBe("stale");
  expect(() =>
    decide(decide(fix, "dismiss", "owner", now), "approve", "owner", now, page),
  ).toThrow();
  expect(() => decide(draft, "approve", "owner", now, page)).toThrow();
});
it("excludes activation day and waits for final data", async () => {
  expect(periods(now, 7)).toEqual({
    start: "2026-10-03",
    beforeEnd: "2026-10-09",
    afterStart: "2026-10-11",
    end: "2026-10-17",
  });
  expect(nextCheck(tracking, new Date(now))).toContain("2026-10-21");
  await checkFix("A", tracking, "example.com", new Date(now));
  expect(query).not.toHaveBeenCalled();
});
const later = new Date("2026-12-01T10:00:00Z");
it("compares exact project pages, preserves zero and finishes only once", async () => {
  let current = tracking;
  for (const days of [7, 14, 30]) {
    current = await checkFix("A", current, "example.com", later);
    expect(current.results.at(-1)?.days).toBe(days);
  }
  expect(query).toHaveBeenCalledWith(
    expect.objectContaining({
      projectId: "A",
      filters: [
        { dimension: "page", operator: "equals", expression: candidate.page },
      ],
      dataState: "final",
    }),
  );
  expect(current.state).toBe("complete");
  expect(nextCheck(current, later)).toBeNull();
  expect(() => record(current, current.results[0], response.siteUrl)).toThrow();
});
it("does not score missing data, changed properties or reverted pages", async () => {
  query.mockResolvedValueOnce({ ...response, rows: [] });
  expect((await checkFix("A", tracking, "example.com", later)).results).toEqual(
    [],
  );
  expect((await checkFix("A", tracking, "other.com", later)).results).toEqual(
    [],
  );
  read.mockResolvedValueOnce({ pages: [page] });
  expect((await checkFix("A", tracking, "example.com", later)).results).toEqual(
    [],
  );
});
