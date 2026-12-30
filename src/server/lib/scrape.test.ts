import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readPages, readSite, readSetupPage } from "@/server/lib/scrape";

describe("readSite SSRF guard", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("blocks a metadata/private host without fetching it", async () => {
    const result = await readSite("169.254.169.254");

    expect(result.blocked).toBe(true);
    expect(result.pages).toEqual([]);
    // The blocked host must be rejected before any outbound page fetch.
    expect(fetch).not.toHaveBeenCalled();
  });

  it("blocks localhost-style targets", async () => {
    const result = await readSite("localhost:3000");

    expect(result.blocked).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("readPages SSRF guard", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("skips private/metadata URLs without fetching them", async () => {
    const result = await readPages([
      "http://169.254.169.254/latest/meta-data/",
      "http://localhost:3000/admin",
    ]);

    expect(result.blocked).toBe(true);
    expect(result.pages).toEqual([]);
    // Every URL is validated before any outbound fetch.
    expect(fetch).not.toHaveBeenCalled();
  });

  it("returns blocked for an empty URL list without fetching", async () => {
    const result = await readPages([]);

    expect(result.blocked).toBe(true);
    expect(result.pages).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("keeps article sections and omits page navigation when collecting writing evidence", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(`
      <html><body>
        <nav>منوی سراسری</nav>
        <main>
          <h1>خدمات لوله‌کشی</h1>
          <h2>محله‌های تحت پوشش</h2><ul><li>صادقیه و پونک</li></ul>
          <aside><p>مطالب نامرتبط</p></aside>
          <h2>هزینه</h2><p>هزینه پس از بازدید اعلام می‌شود.</p>
        </main>
        <footer>پیوندهای فوتر</footer>
      </body></html>
    `),
    );
    const result = await readPages(["https://8.8.8.8/services/"], 1, {
      articleBody: true,
    });
    expect(result.pages[0]?.text).toBe(
      "خدمات لوله‌کشی\nمحله‌های تحت پوشش\nصادقیه و پونک\nهزینه\nهزینه پس از بازدید اعلام می‌شود.",
    );
  });

  it("retries one transient read when enabled, without retrying refusals", async () => {
    const url = "https://8.8.8.8/";
    vi.mocked(fetch)
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(
        new Response("<title>Site</title><p>" + "Service ".repeat(20) + "</p>"),
      );
    expect(
      (await readSetupPage(url, "8.8.8.8", undefined, true)).page?.title,
    ).toBe("Site");
    expect(fetch).toHaveBeenCalledTimes(2);
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 403 }));
    expect(
      (await readSetupPage(url, "8.8.8.8", undefined, true)).page,
    ).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(3);
  });
  it("reads builder sections outside an empty main without counting navigation", async () => {
    const url = "https://8.8.8.8/";
    for (const text of ["real service details ".repeat(8), "short"]) {
      vi.mocked(fetch).mockResolvedValue(
        new Response(
          "<html><title>Office</title><body><nav>" +
            "ignored ".repeat(30) +
            "</nav><main><article>tiny</article></main><div>" +
            text +
            "</div><footer>ignored</footer></body></html>",
        ),
      );
      const { page } = await readSetupPage(url, "8.8.8.8");
      if (text === "short") expect(page).toBeUndefined();
      else {
        expect(page?.text).toContain(text.trim());
        expect(page?.text).not.toContain("ignored");
      }
    }
  });
  it("retains service areas from the middle of a long page in the leading excerpt", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(`<main>
      <h1>خدمات لوله‌کشی</h1><p>${"توضیح خدمت ".repeat(450)}</p>
      <h2>مناطق تحت پوشش در غرب تهران</h2><ul><li>صادقیه و پونک</li><li>اکباتان و شهران</li></ul>
      <h2>مراحل کار</h2><p>${"توضیح مراحل ".repeat(450)}</p>
    </main>`),
    );
    const result = await readPages(["https://8.8.8.8/services/"], 1, {
      articleBody: true,
    });
    expect(result.pages[0]?.text.slice(0, 350)).toContain(
      "صادقیه و پونک\nاکباتان و شهران",
    );
    expect(result.pages[0]?.text.length).toBeLessThan(6_500);
  });
});
