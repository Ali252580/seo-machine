import { it, expect, vi, beforeEach, afterEach } from "vitest";
import { readSetupPage } from "@/server/lib/scrape";
import { collectSetupPages } from "./setupPages";
vi.mock("@/server/lib/clusterSiteIndex", () => ({
  clusterSiteIndex: async () => ({ urls: [] }),
}));
const domain = "8.8.8.8";
const root = "https://" + domain;
const request = vi.fn();
beforeEach(() => {
  request.mockReset();
  vi.stubGlobal("fetch", request);
});
afterEach(() => vi.unstubAllGlobals());
it("recovers a builder page with H1 and div text after two redirects", async () => {
  request
    .mockResolvedValueOnce(Response.redirect(root + "/a"))
    .mockResolvedValueOnce(Response.redirect(root + "/service/"))
    .mockResolvedValueOnce(
      new Response(
        "<main><h1><span>خدمات</span></h1><div>" +
          "تعمیرات ".repeat(20) +
          "</div></main>",
      ),
    );
  const result = await readSetupPage(root, domain);
  expect(result.page).toMatchObject({
    title: "خدمات",
    url: root + "/service/",
  });
  expect(result.trace.status).toBe(200);
});
it("validates every redirect and refuses private targets", async () => {
  request
    .mockResolvedValueOnce(Response.redirect(root + "/a"))
    .mockResolvedValueOnce(Response.redirect("http://127.0.0.1/"));
  expect((await readSetupPage(root, domain)).trace.reason).toContain("مسدود");
  expect(request).toHaveBeenCalledTimes(2);
});
it("separates timeout, 403, challenge and thin HTML", async () => {
  request
    .mockRejectedValueOnce(new DOMException("timeout", "TimeoutError"))
    .mockResolvedValueOnce(new Response("", { status: 403 }))
    .mockResolvedValueOnce(new Response("<title>Just a moment</title>"))
    .mockResolvedValueOnce(new Response("<main><h1>short</h1></main>"));
  const results = await Promise.all(
    [1, 2, 3, 4].map(() => readSetupPage(root, domain)),
  );
  expect(results.map((r) => r.trace.reason)).toEqual([
    "پایان مهلت دریافت",
    "خطای HTTP",
    "صفحهٔ خطا یا مسدود",
    "متن کمتر از ۸۰ نویسه",
  ]);
  expect(results[1].trace.status).toBe(403);
});
it("uses known project pages and deduplicates encoded GSC paths", async () => {
  request.mockImplementation(
    async () =>
      new Response(
        "<main><h1>Service</h1><p>" + "a".repeat(90) + "</p></main>",
      ),
  );
  const batch = await collectSetupPages(
    domain,
    [root + "/%d8%b9", root + "/%D8%B9"],
    [root + "/existing"],
  );
  expect(batch.pages).toHaveLength(2);
  expect(batch.diagnostics).toHaveLength(2);
});
