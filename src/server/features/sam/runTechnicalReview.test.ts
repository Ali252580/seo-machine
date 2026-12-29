import { it, expect, vi, beforeEach } from "vitest";
import { skillRunSchema } from "@/shared/automaticSkills";
import { runTechnicalReview } from "./runTechnicalReview";
const repo = vi.hoisted(() => ({
  getLatestAuditForProject: vi.fn(),
  getPagesForAudit: vi.fn(),
  getIssuesForAudit: vi.fn(),
  readSetupPage:
    vi.fn<
      (
        url: string,
        domain: string,
        inspect: (html: string, final: string) => void,
      ) => Promise<unknown>
    >(),
}));
vi.mock("@/server/features/audit/repositories/AuditRepository", () => ({
  AuditRepository: repo,
}));
vi.mock("@/server/lib/scrape", () => ({ readSetupPage: repo.readSetupPage }));
const url = "https://example.org/";
const audit = {
  id: "audit",
  startUrl: url,
  status: "completed",
  pagesCrawled: 1,
  startedAt: "2026-12-01T10:00:00Z",
};
const page = { url, fetchClass: "ok", statusCode: 200 };
const run = (used: string[] = []) =>
  runTechnicalReview("project", "example.org", used);
beforeEach(() => {
  vi.resetAllMocks();
  repo.getLatestAuditForProject.mockResolvedValue(audit);
  repo.getPagesForAudit.mockResolvedValue([page]);
  repo.getIssuesForAudit.mockResolvedValue([]);
  repo.readSetupPage.mockImplementation(
    async (
      raw: string,
      domain: string,
      inspect: (html: string, final: string) => void,
    ) => {
      inspect("<title>Title</title><h1>Test</h1>", raw);
      return {
        trace: {
          url: raw,
          finalUrl: raw,
          ms: 7,
          status: 200,
          reason: "خوانده شد",
        },
      };
    },
  );
});
it("reviews a completed crawl with issues without backlink or model access", async () => {
  const tools: string[] = [];
  repo.getIssuesForAudit.mockResolvedValue(
    Array.from({ length: 75 }, () => ({
      issueType: "missing-meta-description",
      severity: "warning",
      pageUrl: url,
    })),
  );
  const result = await run(tools);
  expect(result.status).toBe("reviewed");
  expect(result.report).toContain("۷۵ مورد");
  expect(result.report).toContain("۱ تیتر H1");
  expect(result.report).toContain("توضیحات متا ندارد");
  expect(repo.getLatestAuditForProject).toHaveBeenCalledWith("project");
  expect(repo.getPagesForAudit).toHaveBeenCalledWith("audit");
  expect(repo.getIssuesForAudit).toHaveBeenCalledWith("audit", {});
  expect(tools).toEqual([
    "get_audit_status",
    "get_audit_issues",
    "get_audit_pages",
    "read_pages",
  ]);
  expect(
    skillRunSchema.parse({
      ...result,
      tools,
      name: "seo-audit",
      updatedAt: new Date().toISOString(),
    }).auditId,
  ).toBe("audit");
});
it("accepts a crawl without findings", async () =>
  expect((await run()).status).toBe("reviewed"));
it.each([
  null,
  { ...audit, startUrl: "https://other.org/" },
  { ...audit, status: "running" },
])("does not use missing, foreign or unfinished data %j", async (value) => {
  repo.getLatestAuditForProject.mockResolvedValue(value);
  expect((await run()).status).toBe("needs_input");
  expect(repo.getIssuesForAudit).not.toHaveBeenCalled();
  expect(repo.readSetupPage).not.toHaveBeenCalled();
});
it.each([
  { ...audit, status: "failed" },
  { ...audit, pagesCrawled: 2 },
])("retains partial status for unreliable crawls %j", async (value) => {
  repo.getLatestAuditForProject.mockResolvedValue(value);
  expect((await run()).status).toBe("partial");
});
it("keeps blocked live reads visible", async () => {
  repo.readSetupPage.mockResolvedValue({
    trace: { url, finalUrl: url, ms: 20, reason: "blocked" },
  });
  const result = await run();
  expect(result.status).toBe("partial");
  expect(result.diagnostics?.[0].reason).toBe("blocked");
});
it("does not request outside domains or more than three pages", async () => {
  const pages = [
    "https://other.org/",
    url,
    url + "a",
    url + "b",
    url + "c",
  ].map((address) => ({ ...page, url: address }));
  repo.getLatestAuditForProject.mockResolvedValue({
    ...audit,
    pagesCrawled: pages.length,
  });
  repo.getPagesForAudit.mockResolvedValue(pages);
  repo.getIssuesForAudit.mockResolvedValue([
    { pageUrl: pages[0].url, issueType: "missing-h1", severity: "warning" },
  ]);
  expect((await run()).report).not.toContain("other.org");
  expect(repo.readSetupPage.mock.calls.map((args) => args[0])).toEqual([
    url,
    url + "a",
    url + "b",
  ]);
});
it("does not claim completion for empty storage", async () => {
  repo.getPagesForAudit.mockResolvedValue([]);
  expect((await run()).status).toBe("partial");
});

it("separates affected page counts from missing alt occurrences", async () => {
  repo.getIssuesForAudit.mockResolvedValue(
    Array.from({ length: 25 }, (_, i) => ({
      issueType: "images-missing-alt",
      pageUrl: url + i,
      detailsJson: JSON.stringify({ imagesMissingAlt: i + 1 }),
    })),
  );
  const report = (await run()).report;
  expect(report).toContain("۲۵ صفحه");
  expect(report).toContain("۳۲۵");
});
