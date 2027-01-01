import { vi, expect, it, beforeEach } from "vitest";
import { readEvidence, stripEvidence } from "./evidence";
import { createFinal } from "./services/FinalService";
import { collectFinal } from "./finalSources";
import { summaryRows, type SlowSummary } from "@/shared/speed/summary";
import { buildSearchSnapshot, snapshotPeriods } from "./searchSnapshot";
import { downloadText } from "@/client/features/projects/reportDownload";
import { skillRunSchema } from "@/shared/automaticSkills";
const mocks = vi.hoisted(() => ({
  save: vi.fn<
    (p: {
      title: string;
      html: string;
      summary: string;
    }) => Promise<{ reportId: string }>
  >(),
  get: vi.fn(),
  find: vi.fn(),
  summary: vi.fn(),
  read: vi.fn(),
  gsc: vi.fn(),
  ga: vi.fn(),
}));
vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
vi.mock("@/db", () => ({
  db: {
    select: () => ({ from: () => ({ where: () => [{ n: 7, value: null }] }) }),
  },
}));
vi.mock("../gsc/services/GscService", () => ({
  GscService: { getPerformance: mocks.gsc },
}));
vi.mock("../ga4/services/Ga4OrganicOverviewService", () => ({
  Ga4OrganicOverviewService: { getOrganicOverview: mocks.ga },
}));
vi.mock("../visibility/scope", () => ({ resolve: async () => ({}) }));
vi.mock("../visibility/audits", () => ({
  history: async () => [],
  report: vi.fn(),
}));
vi.mock("../speed/summary", () => ({ projectSummary: mocks.summary }));
vi.mock("../speed/storage", () => ({
  scopeFor: async () => ({ domain: "example.org", stamp: "p" }),
  speedDecisions: async () => [],
  raw: async () =>
    JSON.stringify({
      status: "ready",
      updatedAt: new Date().toISOString(),
      sources: { gsc: "ok", ga4: "ok", rank: "ok" },
      analysis: "rules",
      items: [
        {
          id: "i",
          skill: "seo-coach",
          title: "آزمون فرصت",
          action: "بررسی عنوان",
          page: null,
          evidence: "۹۸ نمایش",
        },
      ],
    }),
}));
vi.mock("../sam/automaticSkills", () => ({
  getAutomaticSkillRuns: mocks.read,
}));
vi.mock("../sam/decisionStore", () => ({ listDecisions: async () => [] }));
vi.mock("../content/contentClusters", () => ({
  readContentClusters: async () => [],
  readDiscoveredPages: async () => [],
}));
vi.mock("../dashboard/services/DashboardService", () => ({
  DashboardService: {
    getOverview: async () => ({
      rank: {
        lastCheckedAt: "2010-01-01",
        trackedKeywords: 4,
        top10: 1,
        declined: 2,
        improved: 1,
      },
    }),
  },
}));
vi.mock("./services/ReportService", () => ({
  ReportService: { saveReport: mocks.save, getReportWithHtml: mocks.get },
}));
vi.mock("./repositories/ReportRepository", () => ({
  ReportRepository: { findReportByTitle: mocks.find },
}));
const ctx = {
  organizationId: "org",
  projectId: "p",
  userId: "u",
  role: "owner",
  project: { domain: "example.org" },
};
const speed: SlowSummary = {
  readings: [],
  latest: new Date().toISOString(),
  open: 1,
  waiting: 0,
  weak: 0,
  improved: 0,
  headline: "۱ افت تأییدشده",
  weekly: "۲ ناقص",
  quality: "آزمایشگاه",
  asOf: "۱۴۰۵",
  rows: [
    {
      state: "open",
      device: "mobile",
      url: "https://example.org/<script>evil</script>",
      page: "private-id",
      at: "2026-12-20",
      detail: "LCP · افزایش ۶۱۰ میلی‌ثانیه",
      shot: "private-proof",
    },
  ],
};
const row = {
  keys: ["x"],
  clicks: 12,
  impressions: 123,
  position: 4,
  ctr: 0.1,
};
beforeEach(() => {
  vi.resetAllMocks();
  mocks.summary.mockResolvedValue(speed);
  mocks.read.mockResolvedValue([]);
  mocks.save.mockResolvedValue({ reportId: "new" });
});
it("saves a private snapshot including all subject areas, escaped evidence, priority and provenance without external work", async () => {
  const result = await createFinal(ctx);
  expect(result).toEqual({ reportId: "new", existing: false });
  const doc = mocks.save.mock.calls[0][0];
  expect(doc).toMatchObject({
    projectId: "p",
    organizationId: "org",
    createdByUserId: "u",
    skill: "seo-final",
  });
  for (const text of [
    "آزمون فرصت",
    "اولویت‌های رسیدگی",
    "سرعت سایت",
    "کلیک",
    "رتبه",
    "سئوی فنی",
    "بک‌لینک",
    "مقالات",
    "گروه‌بندی",
    "کلمات ذخیره",
    "رقبا",
    "محلی",
    "هوش مصنوعی",
    "اصلاحی",
    "قدیمی",
    "LCP",
    "۶۱۰",
    "موبایل",
    "۲ ناقص",
    "&lt;script&gt;",
  ])
    expect(doc.html).toContain(text);
  expect(doc.html.endsWith("</html>")).toBe(true);
  expect(readEvidence(doc.html)?.schemaVersion).toBe(1);
  expect(stripEvidence(doc.html)).not.toContain("<!--seo-data:");
  expect(stripEvidence(doc.html)).toContain("</body></html>");
  expect(doc.html).not.toMatch(/<script|private-proof|private-id|<iframe/i);
  expect(mocks.gsc).not.toHaveBeenCalled();
  expect(mocks.ga).not.toHaveBeenCalled();
  mocks.find.mockResolvedValue({ id: "stored" });
  mocks.get.mockResolvedValue({ html: doc.html, report: doc });
  expect(await createFinal(ctx)).toEqual({
    reportId: "stored",
    existing: true,
  });
  expect(mocks.save).toHaveBeenCalledTimes(1);
  mocks.find.mockReset().mockResolvedValueOnce({ id: "stored" });
  mocks.summary.mockResolvedValue(null);
  await createFinal(ctx);
  expect(mocks.save.mock.calls[1][0].title).toContain("نسخهٔ ۲");
  expect(mocks.save.mock.calls[1][0].html).not.toContain("۶۱۰");
});
it("uses connected read-only Google metrics only on request, tolerates an unavailable section", async () => {
  mocks.gsc.mockResolvedValue({ siteUrl: "example.org", rows: [row] });
  mocks.ga.mockResolvedValue({
    current: { sessions: 14, activeUsers: 13 },
    reportMetadata: { hasLimitedData: false },
  });
  mocks.read.mockRejectedValue(new Error("private error text"));
  await createFinal(ctx, true);
  const html = mocks.save.mock.calls[0][0].html;
  expect(html).toContain("۱۴ نشست");
  expect(html).toContain("۱۲ کلیک");
  expect(html).toContain("خواندن ناموفق");
  expect(html).not.toContain("private error text");
  expect(mocks.gsc).toHaveBeenCalledTimes(2);
});
it("honours project feature restrictions when assembling the report", async () => {
  const result = await collectFinal(
    { ...ctx, blocked: ["audit", "recommendations", "search-performance"] },
    true,
  );
  expect(mocks.summary).not.toHaveBeenCalled();
  expect(mocks.read).not.toHaveBeenCalled();
  expect(mocks.gsc).not.toHaveBeenCalled();
  expect(result.speed).toBeNull();
  await expect(createFinal({ ...ctx, blocked: ["reports"] })).rejects.toThrow();
  expect(mocks.save).not.toHaveBeenCalled();
});
it("uses the same figures for saved search, CSV, markdown and print", () => {
  const doc = buildSearchSnapshot({
    site: "example.org",
    periods: snapshotPeriods(7),
    current: [row],
    previous: [],
    queryPages: [],
    speed,
  });
  expect(doc?.summary).toContain(speed.headline);
  expect(doc?.html).toContain("۶۱۰");
  expect(doc?.html).not.toContain("<script>");
  expect(summaryRows(speed)[2][0]).toContain("موبایل");
  const run = skillRunSchema.parse({
    name: "seo-audit",
    updatedAt: new Date().toISOString(),
    report: "نمونه",
    status: "reviewed",
    tools: [],
  });
  for (const type of ["md", "csv"] as const)
    expect(downloadText(run, type, speed)).toContain(speed.headline);
});
