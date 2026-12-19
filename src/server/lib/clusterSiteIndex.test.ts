import { it, expect, vi } from "vitest";
import { clusterSiteIndex } from "./clusterSiteIndex";
const root = "https://example.org/";
it("reads submitted maps first, including children when a registered index is unreadable", async () => {
  const fetch = vi.fn(async (url: string) =>
    url === root + "news.xml"
      ? "<urlset><url><loc><![CDATA[https://www.example.org/تراس-سبز/]]></loc><image:loc>https://example.org/a.jpg</image:loc></url><url><loc>https://other.example/x</loc></url></urlset>"
      : null,
  );
  const result = await clusterSiteIndex(root, 100, fetch, [
    root + "main.xml",
    root + "news.xml",
    "https://other.example/map.xml",
  ]);
  expect(result.source).toBe("gsc");
  expect(result.urls.map(decodeURI)).toEqual([root, root + "تراس-سبز/"]);
  expect(fetch.mock.calls.slice(2, 4).flat()).toEqual([
    root + "main.xml",
    root + "news.xml",
  ]);
  expect(fetch.mock.calls.some(([url]) => url.includes("other.example"))).toBe(
    false,
  );
});
it("keeps successful files, skips cyclic sitemap entries and reads public links without XML", async () => {
  const files: Record<string, string> = {
    [root + "robots.txt"]: "User-agent: *\nDisallow: /hidden",
    [root]:
      '<a href="/news">اخبار</a><a href="/hidden">x</a><a href="https://else.test/a">y</a>',
    [root + "news"]: '<a href="/a">مطلب</a>',
  };
  const fetch = vi.fn(async (url: string) => files[url] ?? null);
  const fallback = await clusterSiteIndex(root, 500, fetch);
  expect(fallback.source).toBe("links");
  expect(fallback.urls).toEqual([root, root + "news", root + "a"]);
  expect(fallback.anchors[root + "a"]).toBe("مطلب");
  files[root + "main.xml"] =
    "<sitemapindex><loc>/main.xml</loc><loc>/missing.xml</loc><loc>/ok.xml</loc></sitemapindex>";
  files[root + "ok.xml"] = "<urlset><loc>/article</loc></urlset>";
  const result = await clusterSiteIndex(root, 200, fetch, [root + "main.xml"]);
  expect(result.source).toBe("gsc");
  expect(result.urls).toContain(root + "article");
  expect(
    fetch.mock.calls.filter(([url]) => url.endsWith("main.xml")),
  ).toHaveLength(1);
});
