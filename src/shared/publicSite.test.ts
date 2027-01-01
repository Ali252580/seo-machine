import { vi, it, expect, afterEach } from "vitest";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});
it("links only canonical public pages and excludes sign-in and private paths", async () => {
  vi.stubEnv("VITE_SITE_PREVIEW", "false");
  vi.stubEnv("VITE_PUBLIC_SITE_ORIGIN", "https://example.org/");
  const { sitemap, pageHead, robots } = await import("./publicSite");
  expect(robots()).toContain("Sitemap: https://example.org/sitemap.xml");
  expect(sitemap().match(/<loc>/g)).toHaveLength(5);
  expect(sitemap()).not.toMatch(/sign-|\/p\/|admin|\/r\//);
  for (const path of [
    "/",
    "/docs",
    "/pricing",
    "/privacy",
    "/terms-and-conditions",
  ] as const) {
    expect(sitemap()).toContain("<loc>https://example.org" + path + "</loc>");
    expect(pageHead(path, "title", "desc").links[0].href).toBe(
      "https://example.org" + path,
    );
  }
  for (const path of ["/sign-in", "/sign-up"] as const)
    expect(pageHead(path, "title", "desc").meta).toContainEqual({
      name: "robots",
      content: "noindex, nofollow",
    });
});
it("keeps preview builds out of the index", async () => {
  vi.stubEnv("VITE_SITE_PREVIEW", "true");
  const { sitemap, pageHead, robots } = await import("./publicSite");
  expect(sitemap()).not.toContain("<url>");
  expect(robots()).toContain("Disallow: /");
  expect(pageHead("/", "title", "desc").meta).toContainEqual({
    name: "robots",
    content: "noindex, nofollow",
  });
});
