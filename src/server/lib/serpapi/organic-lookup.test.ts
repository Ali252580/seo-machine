import { noteBalance } from "./availability";
import { beforeEach, it, expect, vi, describe } from "vitest";
import { input, organicPage, mocks } from "./rank-fixtures";
import {
  fetchSerpApiRankCheck,
  fetchSerpApiOrganicResults,
} from "./rank-tracking";
import { checkIranRankServiceHealth } from "./iran-playwright-client";

describe("SerpApi rank tracking", () => {
  beforeEach(() => {
    noteBalance("SERPAPI_API_KEY", 1);
  });
  it("extracts the first related block during the existing organic lookup without another search", async () => {
    const send = vi
      .fn<(url: URL, options?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(
        organicPage(["https://a.test"], {
          related_searches: [
            { query: "نمونه روف گاردن در ایران", block_position: 1 },
          ],
          serpapi_pagination: {
            next: "https://serpapi.com/search.json?start=10",
          },
        }),
      )
      .mockResolvedValueOnce(
        organicPage(["https://b.test"], {
          related_searches: [{ query: "page 2" }],
        }),
      );
    vi.stubGlobal("fetch", send);
    const record = vi.fn(async () => {});
    const onRelated = vi.fn();
    const items = await fetchSerpApiOrganicResults(
      "test",
      {
        ...input,
        keyword: "روف گاردن",
        locationCode: 2364,
        languageCode: "fa",
        onRelated,
      },
      record,
    );
    expect(items).toHaveLength(2);
    expect(send).toHaveBeenCalledTimes(2);
    expect(record).toHaveBeenCalledTimes(2);
    expect(onRelated).toHaveBeenCalledTimes(1);
    expect(onRelated).toHaveBeenCalledWith([
      { query: "نمونه روف گاردن در ایران", block_position: 1 },
    ]);
  });
  it("probes only the configured health endpoint without search data or credentials", async () => {
    mocks.getOptionalEnvValue.mockImplementation(async (name: string) =>
      name === "IRAN_SERP_API_URL" ? "https://iran.example/search" : "test",
    );
    const fetchMock = vi
      .fn<(url: string | URL, options?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(Response.json({ ok: true }))
      .mockResolvedValueOnce(new Response("not a service"));
    vi.stubGlobal("fetch", fetchMock);
    expect(await checkIranRankServiceHealth()).toMatchObject({ ok: true });
    expect(await checkIranRankServiceHealth()).toMatchObject({ ok: false });
    const [url, options] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("https://iran.example/health");
    expect(options).not.toHaveProperty("headers");
    expect(options).not.toHaveProperty("body");
  });
  it.each([
    ["Your account has run out of searches.", 2],
    ["Hourly search limit reached", 1],
  ] as const)(
    "only retries explicit credit exhaustion (%s)",
    async (error, count) => {
      mocks.getOptionalEnvValue.mockImplementation((name: string) =>
        name === "SERPAPI_API_KEY"
          ? "first"
          : name === "SERPAPI_FALLBACK_KEYS"
            ? "first, second,second"
            : undefined,
      );
      const send = vi
        .fn<(url: URL, options?: RequestInit) => Promise<Response>>()
        .mockResolvedValueOnce(Response.json({ error }, { status: 429 }))
        .mockResolvedValueOnce(organicPage(["https://example.com/post"]));
      vi.stubGlobal("fetch", send);
      const task = fetchSerpApiRankCheck("first", input);
      if (count === 1) await expect(task).rejects.toThrow();
      else
        await expect(task).resolves.toMatchObject({
          searchesUsed: 1,
          data: { position: 1 },
        });
      expect(
        send.mock.calls.map(([url]) => url.searchParams.get("api_key")),
      ).toEqual(["first", "second"].slice(0, count));
    },
  );

  it("keeps the Persian article query and counts one successful search on fallback", async () => {
    const keyword = "خدمات لوله‌کشی در غرب تهران";
    mocks.getOptionalEnvValue.mockImplementation((name: string) =>
      name === "SERPAPI_API_KEY"
        ? "main"
        : name === "SERPAPI_FALLBACK_KEYS"
          ? "main, backup"
          : undefined,
    );
    const send = vi
      .fn<(url: URL, options?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(
        Response.json(
          { error: "Your account has run out of searches." },
          { status: 429 },
        ),
      )
      .mockResolvedValueOnce(
        organicPage([
          "https://example.com/services",
          "https://example.org/guide",
        ]),
      );
    vi.stubGlobal("fetch", send);
    const record = vi.fn(async () => {});
    const results = await fetchSerpApiOrganicResults(
      "main",
      {
        keyword,
        locationCode: 2364,
        languageCode: "fa",
        depth: 10,
      },
      record,
    );
    expect(
      send.mock.calls.map(([url]) => url.searchParams.get("api_key")),
    ).toEqual(["main", "backup"]);
    for (const [url] of send.mock.calls) {
      expect(url.searchParams.get("q")).toBe(keyword);
      expect(url.searchParams.get("lat")).toBe("35.69439");
      expect(url.searchParams.get("lon")).toBe("51.42151");
      expect(url.searchParams.has("location")).toBe(false);
      expect(url.searchParams.get("gl")).toBe("ir");
      expect(url.searchParams.get("hl")).toBe("fa");
    }
    expect(results.map((item) => item.domain)).toEqual([
      "example.com",
      "example.org",
    ]);
    expect(record).toHaveBeenCalledTimes(1);
  });
});
