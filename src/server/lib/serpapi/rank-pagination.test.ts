import { it, expect, vi, describe } from "vitest";
import { input, organicPage, scrapingDogPage } from "./rank-fixtures";
import {
  TEHRAN_LOCATION_NAME,
  formatLocationLabel,
} from "@/shared/keyword-locations";
import { assertSerpApiLocationAccepted } from "./locations";
import {
  estimateSerpMetrics,
  fetchScrapingDogRankCheck,
  fetchSerpApiRankCheck,
} from "./rank-tracking";

describe("Rank pagination and targeting", () => {
  it("paginates Scrapingdog results", async () => {
    const fetchMock = vi
      .fn<(url: string | URL, options?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(
        scrapingDogPage(
          Array.from(
            { length: 9 },
            (_, index) => `https://other${index}.test/`,
          ),
          { scrapingdog_pagination: { page_no: { 2: "next" } } },
        ),
      )
      .mockResolvedValueOnce(scrapingDogPage(["https://example.com/winner"]));
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchScrapingDogRankCheck("secret", input);

    expect(result.data.position).toBe(11);
    expect(result.searchesUsed).toBe(2);
    const secondUrl = new URL(String(fetchMock.mock.calls[1]?.[0]));
    expect(secondUrl.searchParams.get("page")).toBe("1");
  });

  it("matches the tracked domain and its subdomains", async () => {
    const fetchMock = vi
      .fn<(url: string | URL, options?: RequestInit) => Promise<Response>>()
      .mockResolvedValue(
        organicPage([
          "https://other.test/one",
          "https://blog.example.com/result",
        ]),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchSerpApiRankCheck("secret", input);

    expect(result).toMatchObject({
      searchesUsed: 1,
      data: {
        position: 2,
        url: "https://blog.example.com/result",
      },
    });
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.searchParams.get("api_key")).toBe("secret");
    expect(url.searchParams.get("gl")).toBe("us");
    expect(url.searchParams.get("no_cache")).toBe("true");
  });

  it("uses country-level targeting for Iran rank checks", async () => {
    const fetchMock = vi
      .fn<(url: string | URL, options?: RequestInit) => Promise<Response>>()
      .mockResolvedValue(organicPage(["https://example.com/result"]));
    vi.stubGlobal("fetch", fetchMock);

    await fetchSerpApiRankCheck("secret", {
      ...input,
      keyword: "روف گاردن",
      locationCode: 2364,
      languageCode: "fa",
    });

    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.searchParams.get("gl")).toBe("ir");
    expect(url.searchParams.get("hl")).toBe("fa");
    expect(url.searchParams.has("lat")).toBe(false);
    expect(url.searchParams.has("lon")).toBe(false);
    expect(url.searchParams.has("nfpr")).toBe(false);
    expect(url.searchParams.has("location")).toBe(false);
  });

  it("validates the Tehran GPS preset only in Iran, independently of the city catalog", async () => {
    const fetchMock = vi
      .fn<(url: string | URL, options?: RequestInit) => Promise<Response>>()
      .mockResolvedValue(Response.json([]));
    vi.stubGlobal("fetch", fetchMock);
    await assertSerpApiLocationAccepted({
      countryCode: "ir",
      locationName: TEHRAN_LOCATION_NAME,
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(formatLocationLabel(TEHRAN_LOCATION_NAME)).toBe("ایران، تهران");
    await expect(
      assertSerpApiLocationAccepted({
        countryCode: "us",
        locationName: TEHRAN_LOCATION_NAME,
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it.each(["desktop", "mobile"] as const)(
    "uses Tehran coordinates for %s without a conflicting named location",
    async (device) => {
      const fetchMock = vi
        .fn<(url: string | URL, options?: RequestInit) => Promise<Response>>()
        .mockResolvedValue(organicPage(["https://example.com/result"]));
      vi.stubGlobal("fetch", fetchMock);

      await fetchSerpApiRankCheck("secret", {
        ...input,
        locationCode: 2364,
        languageCode: "fa",
        locationName: TEHRAN_LOCATION_NAME,
        device,
      });

      const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
      expect(url.searchParams.get("lat")).toBe("35.69439");
      expect(url.searchParams.get("lon")).toBe("51.42151");
      expect(url.searchParams.get("device")).toBe(device);
      expect(url.searchParams.get("gl")).toBe("ir");
      expect(url.searchParams.get("hl")).toBe("fa");
      expect(url.searchParams.has("location")).toBe(false);
    },
  );

  it.each([
    { organic_results: [] },
    { organic_results: undefined },
    { organic_results: [{ position: 1, link: "invalid" }] },
    { search_metadata: { status: "Processing" } },
    { search_parameters: { gl: "us" } },
    { search_parameters: { hl: "en" } },
    { search_parameters: { device: "mobile" } },
  ])(
    "rejects unverifiable results instead of storing an Iran rank %j",
    async (extra) => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(organicPage(["https://example.com/"], extra)),
      );
      await expect(
        fetchSerpApiRankCheck("secret", {
          ...input,
          locationCode: 2364,
          languageCode: "fa",
        }),
      ).rejects.toMatchObject({
        code: "UPSTREAM_UNAVAILABLE",
        searchesUsed: 0,
      });
    },
  );

  it("does not report absence after a truncated page with no continuation", async () => {
    const fetchMock = vi
      .fn<(url: string | URL, options?: RequestInit) => Promise<Response>>()
      .mockResolvedValue(organicPage(["https://other.test/"]));
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchSerpApiRankCheck("secret", input)).rejects.toMatchObject({
      code: "UPSTREAM_UNAVAILABLE",
      searchesUsed: 1,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not turn a missing second page into a not-found rank", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          organicPage(
            Array.from({ length: 10 }, (_, i) => "https://other.test/" + i),
          ),
        )
        .mockResolvedValueOnce(organicPage([])),
    );
    await expect(fetchSerpApiRankCheck("secret", input)).rejects.toMatchObject({
      code: "UPSTREAM_UNAVAILABLE",
      searchesUsed: 1,
    });
  });

  it.each(["Shiraz,Fars Province,Iran", "Rey,Tehran Province,Iran"])(
    "preserves the selected Iranian city %s",
    async (locationName) => {
      const fetchMock = vi
        .fn<(url: string | URL, options?: RequestInit) => Promise<Response>>()
        .mockResolvedValue(organicPage(["https://example.com/result"]));
      vi.stubGlobal("fetch", fetchMock);

      await fetchSerpApiRankCheck("secret", {
        ...input,
        locationCode: 2364,
        languageCode: "fa",
        locationName,
      });

      const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
      expect(url.searchParams.get("location")).toBe(locationName);
      expect(url.searchParams.has("lat")).toBe(false);
      expect(url.searchParams.has("lon")).toBe(false);
    },
  );
});
describe("Page offsets", () => {
  it("paginates and converts page-relative positions to absolute rank", async () => {
    const firstPage = Array.from(
      { length: 10 },
      (_, index) => "https://other" + index + ".test/",
    );
    const fetchMock = vi
      .fn<(url: string | URL, options?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(organicPage(firstPage, { local_results: [{}] }))
      .mockResolvedValueOnce(
        organicPage(["https://another.test/", "https://example.com/winner"]),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchSerpApiRankCheck("secret", input);

    expect(result.data.position).toBe(12);
    expect(result.data.serpFeatures).toEqual(
      expect.arrayContaining(["organic", "local"]),
    );
    expect(result.searchesUsed).toBe(2);
    const secondUrl = new URL(String(fetchMock.mock.calls[1]?.[0]));
    expect(secondUrl.searchParams.get("start")).toBe("10");
  });

  it("follows SerpApi pagination when a rich SERP returns fewer than ten organic rows", async () => {
    const fetchMock = vi
      .fn<(url: string | URL, options?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(
        organicPage(
          Array.from(
            { length: 8 },
            (_, index) => `https://other${index}.test/`,
          ),
          {
            serpapi_pagination: { next: "https://serpapi.com/search?start=10" },
          },
        ),
      )
      .mockResolvedValueOnce(organicPage(["https://example.com/winner"]));
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchSerpApiRankCheck("secret", input);

    expect(result.data.position).toBe(11);
    expect(result.searchesUsed).toBe(2);
  });

  it.each(["next", "next_link"] as const)(
    "uses the provider offset from %s without changing the search",
    async (paginationKey) => {
      const fetchMock = vi
        .fn<(url: string | URL, options?: RequestInit) => Promise<Response>>()
        .mockResolvedValueOnce(
          organicPage(
            Array.from({ length: 8 }, (_, i) => "https://other" + i + ".test"),
            {
              serpapi_pagination: {
                [paginationKey]: "https://serpapi.com/search.json?start=8",
              },
            },
          ),
        )
        .mockResolvedValueOnce(organicPage(["https://example.com/result"]));
      vi.stubGlobal("fetch", fetchMock);
      const result = await fetchSerpApiRankCheck("secret", {
        ...input,
        locationCode: 2364,
        languageCode: "fa",
        device: "mobile",
      });
      expect(result.data.position).toBe(9);
      const second = new URL(String(fetchMock.mock.calls[1]?.[0]));
      expect(Object.fromEntries(second.searchParams)).toMatchObject({
        start: "8",
        gl: "ir",
        hl: "fa",
        device: "mobile",
      });
    },
  );

  it("does not report a position outside the chosen depth", async () => {
    const results = Array.from(
      { length: 10 },
      (_, i) => "https://other" + i + ".test",
    );
    const fetchMock = vi
      .fn<(url: string | URL, options?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(
        organicPage([...results, "https://example.com/result"]),
      );
    vi.stubGlobal("fetch", fetchMock);
    expect(
      await fetchSerpApiRankCheck("secret", { ...input, depth: 10 }),
    ).toMatchObject({
      searchesUsed: 1,
      data: { position: null, url: null },
    });
  });

  it("keeps an incomplete depth check distinct from an absent domain without extra quota", async () => {
    const results = Array.from(
      { length: 8 },
      (_, i) => "https://other" + i + ".test",
    );
    const fetchMock = vi
      .fn<(url: string | URL, options?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(
        organicPage(results, {
          serpapi_pagination: {
            next: "https://serpapi.com/search.json?start=8",
          },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      fetchSerpApiRankCheck("secret", { ...input, depth: 10 }),
    ).rejects.toMatchObject({
      code: "UPSTREAM_UNAVAILABLE",
      searchesUsed: 1,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects a repeated results page before storing an unchecked rank", async () => {
    const results = Array.from(
      { length: 10 },
      (_, i) => "https://other" + i + ".test",
    );
    const fetchMock = vi
      .fn<(url: string | URL, options?: RequestInit) => Promise<Response>>()
      .mockImplementation(() => Promise.resolve(organicPage(results)));
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchSerpApiRankCheck("secret", input)).rejects.toMatchObject({
      code: "UPSTREAM_UNAVAILABLE",
      searchesUsed: 2,
    });
  });

  it("returns a null rank when the result depth is exhausted", async () => {
    const page = Array.from(
      { length: 10 },
      (_, index) => "https://other" + index + ".test/",
    );
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(organicPage(page))
        .mockResolvedValueOnce(
          organicPage(page.map((link) => link.replace(".test", ".example"))),
        ),
    );

    const result = await fetchSerpApiRankCheck("secret", input);

    expect(result.data.position).toBeNull();
    expect(result.data.url).toBeNull();
    expect(result.searchesUsed).toBe(2);
  });

  it("calculates repeatable estimated metrics from SERP signals", () => {
    const metrics = estimateSerpMetrics(
      {
        search_information: { total_results: 1_000_000 },
        organic_results: [
          { position: 1, title: "Buy SEO service", link: "https://one.test" },
          { position: 2, title: "SEO guide", link: "https://two.test" },
        ],
        top_ads: [{}, {}],
        shopping_results: [{}],
        related_questions: [{}],
      },
      { keyword: "buy seo service", locationCode: 2840 },
    );

    expect(metrics.searchVolume).toBe(10_000);
    expect(metrics.keywordDifficulty).toBe(70);
    expect(metrics.cpc).toBe(2);
  });

  it("unwraps Google redirect links and accepts a URL as the target domain", async () => {
    const destination = "https://example.com/right-page?ref=google";
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          organicPage([
            `https://www.google.com/url?url=${encodeURIComponent(destination)}`,
          ]),
        ),
    );

    const result = await fetchSerpApiRankCheck("secret", {
      ...input,
      targetDomain: "https://www.example.com/path",
    });

    expect(result.data.url).toBe(destination);
  });
});
