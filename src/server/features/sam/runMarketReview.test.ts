import { it, expect, vi, beforeEach } from "vitest";
import { skillRunSchema, type SkillRun } from "@/shared/automaticSkills";
import { runMarketReview } from "./runMarketReview";
import { externalUrls, recentRivals } from "./marketTargets";
const api = vi.hoisted(() => ({
  getProjectContext: vi.fn(),
  readSetupPage: vi.fn(),
  readPages: vi.fn(),
  searchArticleSources:
    vi.fn<
      (
        term: string,
        market: unknown,
        customer: unknown,
        limit: unknown,
        options: { linkProspects: boolean },
      ) => Promise<unknown>
    >(),
  generateText: vi.fn(),
}));
vi.mock(
  "@/server/features/project-context/services/ProjectContextService",
  () => ({ ProjectContextService: api }),
);
vi.mock("@/server/features/content/searchArticleSources", () => api);
vi.mock("@/server/lib/runtime-env", () => ({
  getOptionalEnvValue: async () => "test",
}));
vi.mock("@/server/lib/scrape", () => api);
vi.mock("ai", () => ({
  generateText: api.generateText,
  Output: { object: () => ({}) },
}));
vi.mock("@/server/billing/subscription", () => ({}));
vi.mock("@/server/lib/openrouter-cost", () => ({}));
const domain = "example.org",
  url = "https://other.ir/a",
  site = "https://example.org/";
const run = (
  name: Parameters<typeof runMarketReview>[0]["name"],
  previous: SkillRun[] = [],
) =>
  runMarketReview({
    projectId: "p",
    name,
    used: [],
    previous,
    owner: { domain, locationCode: 2364, languageCode: "fa" },
    customer: {
      organizationId: "org",
      userId: "user",
      userEmail: "user@example.org",
      projectId: "p",
    },
    textModel: { provider: "openai", model: vi.fn() },
    beforeCall: async () => {},
  });
const result = (area = "", id = 0) =>
  api.generateText.mockResolvedValue({
    finishReason: "stop",
    text: JSON.stringify({
      area,
      items: [
        {
          id,
          eligible: true,
          proof: "تعمیرات",
          finding: "test",
          action: "act",
        },
      ],
    }),
  });
const page = (address: string) => ({
  url: address,
  title: "تعمیرات غرب تهران",
  text: "سرویس",
});
beforeEach(() => {
  vi.resetAllMocks();
  api.getProjectContext.mockResolvedValue({ competitors: [], keyPages: [] });
  api.readPages.mockResolvedValue({ pages: [page(site)] });
  api.searchArticleSources.mockResolvedValue([{ url }, { url: site }]);
  api.readSetupPage.mockImplementation(
    async (address: string, d: string, inspect: (html: string) => void) => {
      inspect('<a href="tel:123">تماس</a>');
      return { page: page(address) };
    },
  );
  result();
});
it("passes only recently discovered live pages to comparison and never registers competitors", async () => {
  const discovery = await run("competitive-landscape");
  const stored = skillRunSchema.parse({
    ...discovery,
    updatedAt: new Date().toISOString(),
    tools: [],
    name: "competitive-landscape",
  });
  expect(stored.discovery?.urls).toEqual([url]);
  expect(recentRivals("new.ir", [stored])).toEqual([]);
  expect(
    recentRivals(domain, [{ ...stored, updatedAt: new Date(0).toISOString() }]),
  ).toEqual([]);
  const report = await run("competitor-analysis", [stored]);
  expect(report.status).toBe("reviewed");
  expect(report.report).toContain("پیشنهادهای");
  expect(report.report).toContain(url);
  expect(api.searchArticleSources).toHaveBeenCalledTimes(1);
});
it("does not compare invented rivals", async () => {
  expect((await run("competitor-analysis")).status).toBe("needs_input");
  expect(api.generateText).not.toHaveBeenCalled();
});
it("keeps unavailable registered competitors visible", async () => {
  api.getProjectContext.mockResolvedValue({
    competitors: [{ domain: "other.ir" }, { domain: "missing.ir" }],
  });
  api.readSetupPage.mockImplementation(async (address: string) => ({
    page: address.includes("missing") ? null : page(address),
  }));
  const report = await run("competitor-analysis");
  expect(report.status).toBe("partial");
  expect(report.report).toContain("missing.ir");
});
it("filters own subdomains, credentials and repeated hosts", () => {
  expect(
    externalUrls(domain, [
      site,
      "https://news.example.org",
      "https://a:b@foo.ir",
      url,
      "https://www.other.ir/b",
    ]),
  ).toEqual([url]);
});
it("uses independent link prospects without claiming backlinks", async () => {
  const report = await run("link-prospecting");
  expect(report.marketCheck?.urls).toEqual([url]);
  expect(report.status).toBe("reviewed");
  expect(report.report).toContain(url);
  expect(api.searchArticleSources.mock.calls[0][4].linkProspects).toBe(true);
});
it("rejects a fabricated page id", async () => {
  result("", 42);
  expect((await run("competitive-landscape")).status).toBe("partial");
});
it("distinguishes upstream search failure from zero results", async () => {
  api.searchArticleSources.mockRejectedValue(new Error("offline"));
  expect((await run("competitive-landscape")).status).toBe("error");
});
it("requires a service area present on site", async () => {
  result("شیراز");
  expect((await run("local-seo")).status).toBe("needs_input");
  result("غرب تهران");
  const local = await run("local-seo");
  expect(local.marketCheck?.items[0].title).toContain("ساختاریافته");
  expect(local.status).toBe("reviewed");
  expect(local.report).toContain("۱ صفحه پیوند تماس");
  expect(local.report).toContain("رتبهٔ نقشه اندازه‌گیری نشد");
});
it("does not promote a directory or a rejected article to rival", async () => {
  api.generateText.mockResolvedValue({
    finishReason: "stop",
    text: JSON.stringify({
      area: "",
      items: [
        {
          id: 0,
          eligible: false,
          proof: "directory",
          finding: "not a provider",
          action: "skip",
        },
      ],
    }),
  });
  const review = await run("competitive-landscape");
  expect(review.discovery).toBeUndefined();
  expect(review.status).toBe("partial");
});

it("uses a real key page when the home page is not readable", async () => {
  api.getProjectContext.mockResolvedValue({
    competitors: [{ domain: "other.ir" }],
    keyPages: [{ url: site + "service" }],
  });
  api.readSetupPage.mockImplementation(async (address: string) => ({
    page: address === site ? null : page(address),
  }));
  const report = await run("competitor-analysis");
  expect(report.status).toBe("reviewed");
  expect(report.report).toContain(site + "service");
});

it("compares observed titles when the model omits a registered comparison", async () => {
  api.getProjectContext.mockResolvedValue({
    competitors: [{ domain: "other.ir" }],
    keyPages: [],
  });
  api.generateText.mockResolvedValue({
    finishReason: "stop",
    text: JSON.stringify({ area: "", items: [] }),
  });
  api.readSetupPage.mockImplementation(async (address: string) => ({
    page: {
      ...page(address),
      title: address === site ? "Green roof" : "Green gardens",
    },
  }));
  const report = await run("competitor-analysis");
  expect(report.status).toBe("reviewed");
  expect(report.report).toContain("مقایسهٔ مستقیم");
  expect(report.report).toContain("عنوان طرف مقایسه · Green gardens");
  expect(report.report).toContain("متمایز در عنوان طرف مقابل · gardens");
  expect(report.report).toContain("مشترک عنوان‌ها · green");
});
