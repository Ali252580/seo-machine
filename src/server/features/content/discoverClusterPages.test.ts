import { beforeEach, expect, it, vi } from "vitest";
import type * as SiteCategories from "./siteCategories";
const mocks = vi.hoisted(() => ({
  wp: vi.fn(),
  gsc: vi.fn(),
  discover: vi.fn(),
  read: vi.fn<
    (
      urls: string[],
      limit: number,
      options: { inspectHtml: (html: string) => void },
    ) => Promise<unknown>
  >(),
  categories: vi.fn(),
  structure: vi.fn(),
}));
vi.mock("@/server/features/wordpress/WordPressService", () => ({
  listWordPressPages: mocks.wp,
  listWordPressCategories: mocks.categories,
}));
vi.mock("./siteCategories", async (importOriginal) => ({
  ...(await importOriginal<typeof SiteCategories>()),
  discoverSiteCategories: mocks.structure,
}));
vi.mock("@/server/features/gsc/services/GscService", () => ({
  GscService: { getPerformance: mocks.gsc },
}));
vi.mock("@/server/lib/scrape", () => ({
  discoverSiteUrls: mocks.discover,
  readPages: mocks.read,
}));
import {
  discoverContentPages,
  discoverWritingPages,
} from "./discoverClusterPages";
const project = { id: "p1", domain: "example.com" };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.read.mockResolvedValue({ pages: [] });
  mocks.categories.mockResolvedValue([]);
  mocks.structure.mockResolvedValue([]);
});
it("skips template taxonomy pages before fetching titles or proposing links", async () => {
  const real = "https://example.com/plumbing/";
  const template = "https://example.com/fusion_tb_category/footer/";
  mocks.discover.mockResolvedValue({ urls: [template, real] });
  mocks.read.mockResolvedValue({ pages: [{ url: real, title: "Plumbing" }] });
  mocks.structure.mockResolvedValue([{ url: template, title: "Plumbing" }]);
  const result = await discoverContentPages(project, "sitemap", "");
  expect(result.map((page) => page.url)).toEqual([real]);
  expect(mocks.read).toHaveBeenCalledTimes(1);
  expect(mocks.read).toHaveBeenCalledWith(
    [real],
    1,
    expect.objectContaining({ inspectHtml: expect.any(Function) as unknown }),
  );
});
it("finds site articles during writing without requiring prior manual discovery", async () => {
  mocks.discover.mockResolvedValue({ urls: [] });
  const article = {
    url: "https://example.com/care",
    title: "نگهداری باغ",
    kind: "article",
  };
  mocks.structure.mockResolvedValue([article]);
  expect(await discoverWritingPages(project)).toEqual({
    pages: [article],
    unavailable: false,
  });
});
it("reports fresh discovery failure so writing can use existing evidence", async () => {
  mocks.discover.mockRejectedValue(new Error("unavailable"));
  expect(await discoverWritingPages(project)).toEqual({
    pages: [],
    unavailable: true,
  });
});
it("does not mistake an unreachable fallback homepage for an empty site", async () => {
  mocks.discover.mockResolvedValue({
    urls: ["https://example.com/"],
    blocked: false,
  });
  expect((await discoverWritingPages(project)).unavailable).toBe(true);
  mocks.read.mockResolvedValue({
    pages: [{ url: "https://example.com/", title: "Garden studio" }],
  });
  expect((await discoverWritingPages(project)).unavailable).toBe(false);
});
it("discovers public pages without calling either integration and excludes external URLs", async () => {
  mocks.discover.mockResolvedValue({
    urls: [
      "https://example.com/garden",
      "https://example.com/garden",
      "https://other.com/page",
    ],
  });
  mocks.read.mockResolvedValue({
    pages: [{ url: "https://example.com/garden", title: "Garden design" }],
  });
  expect(await discoverContentPages(project, "sitemap", "")).toEqual([
    {
      url: "https://example.com/garden",
      title: "Garden design",
      sources: ["sitemap"],
    },
  ]);
  expect(mocks.wp).not.toHaveBeenCalled();
  expect(mocks.gsc).not.toHaveBeenCalled();
});
it("finds GSC pages by query and scopes the request to the project", async () => {
  mocks.gsc.mockResolvedValue({
    request: { startDate: "2026-10-01", endDate: "2026-10-28" },
    rows: [
      { keys: ["https://example.com/123", "garden design"] },
      { keys: ["https://other.com/123", "garden"] },
    ],
  });
  expect(await discoverContentPages(project, "gsc", "garden")).toEqual([
    {
      url: "https://example.com/123",
      title: "123",
      sources: ["gsc"],
      gsc: { start: "2026-10-01", end: "2026-10-28", terms: ["garden design"] },
    },
  ]);
  expect(mocks.gsc).toHaveBeenCalledWith(
    expect.objectContaining({ projectId: "p1", dimensions: ["page", "query"] }),
  );
  expect(mocks.wp).not.toHaveBeenCalled();
  expect(mocks.discover).not.toHaveBeenCalled();
});
it("only exposes published same-site WordPress entries", async () => {
  mocks.wp.mockResolvedValue(
    ["publish", "draft"].map((status) => ({
      status,
      link: `https://example.com/${status}`,
      title: { rendered: "<b>Garden</b>" },
      slug: status,
    })),
  );
  expect(await discoverContentPages(project, "wordpress", "garden")).toEqual([
    {
      url: "https://example.com/publish",
      title: "Garden",
      sources: ["wordpress"],
    },
  ]);
  expect(mocks.gsc).not.toHaveBeenCalled();
  expect(mocks.discover).not.toHaveBeenCalled();
});

it("includes uncategorized published posts as articles without misclassifying pages", async () => {
  mocks.wp.mockResolvedValue(
    ["page", "post"].map((kind) => ({
      kind,
      status: "publish",
      link: `https://example.com/${kind}`,
      title: { rendered: kind },
      slug: kind,
    })),
  );
  const result = await discoverContentPages(project, "wordpress", "");
  expect(result).toEqual([
    { url: "https://example.com/page", title: "page", sources: ["wordpress"] },
    {
      url: "https://example.com/post",
      title: "post",
      sources: ["wordpress"],
      kind: "article",
      categoryUrls: [],
    },
  ]);
});

it("distinguishes structure-only URLs and preserves both sources for a shared URL", async () => {
  const url = "https://example.com/roof";
  mocks.gsc.mockResolvedValue({
    request: { startDate: "2026-10-01", endDate: "2026-10-28" },
    rows: [{ keys: [url, "روف گاردن"] }, { keys: [url, "روف گاردن"] }],
  });
  mocks.structure.mockResolvedValue([
    { url, title: "بام", sources: ["navigation"] },
    { url: "https://example.com/other", title: "باغ", sources: ["navigation"] },
  ]);
  const pages = await discoverContentPages(project, "gsc", "");
  expect(pages).toHaveLength(2);
  expect(pages[0]).toMatchObject({
    sources: ["gsc", "navigation"],
    gsc: { terms: ["روف گاردن"] },
  });
  expect(pages[1].gsc).toBeUndefined();
  expect(pages[1].sources).toEqual(["navigation"]);
});
it("keeps live evidence for a product on an opaque URL without a second request", async () => {
  const url = "https://example.com/47";
  mocks.discover.mockResolvedValue({ urls: [url] });
  mocks.read.mockImplementationOnce(async (_urls, _limit, options) => {
    options.inspectHtml(
      '<body class="single-product"><article>کالا</article></body>',
    );
    return { pages: [{ url, title: "تجهیزات باغ" }] };
  });
  const result = await discoverContentPages(project, "sitemap", "");
  expect(result[0]).toMatchObject({ url, pageType: "product" });
  expect(mocks.read).toHaveBeenCalledTimes(1);
});
