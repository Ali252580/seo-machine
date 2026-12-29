import { afterEach, describe, expect, it, vi } from "vitest";
import {
  TEHRAN_LOCATION_NAME,
  formatLocationLabel,
} from "@/shared/keyword-locations";
import { assertSerpApiLocationAccepted } from "./locations";

const mocks = vi.hoisted(() => ({
  assertUsageCreditsAvailable: vi.fn(),
  getOrCreateOrganizationCustomer: vi.fn(),
  trackUsageCreditSpend: vi.fn(),
  getOptionalEnvValue: vi.fn(),
  isHostedServerAuthMode: vi.fn(),
}));

vi.mock("@/server/billing/subscription", () => ({
  hold: vi.fn().mockResolvedValue(undefined),
  release: vi.fn(),
  assertUsageCreditsAvailable: mocks.assertUsageCreditsAvailable,
  getOrCreateOrganizationCustomer: mocks.getOrCreateOrganizationCustomer,
  trackUsageCreditSpend: mocks.trackUsageCreditSpend,
}));
vi.mock("@/server/lib/runtime-env", () => ({
  getOptionalEnvValue: mocks.getOptionalEnvValue,
  getRequiredEnvValue: async (name: string) => {
    const value: unknown = await mocks.getOptionalEnvValue(name);
    if (typeof value !== "string") throw new Error(`Missing ${name}`);
    return value;
  },
  isHostedServerAuthMode: mocks.isHostedServerAuthMode,
}));
import {
  createSerpApiRankClient,
  estimateSerpMetrics,
  fetchIranPlaywrightRankCheck,
  fetchScrapingDogRankCheck,
  fetchSerpApiRankCheck,
  fetchSerpApiOrganicResults,
} from "./rank-tracking";
import {
  checkIranRankServiceHealth,
  IranGoogleChallengeError,
} from "./iran-playwright-client";

const input = {
  keyword: "rank tracker",
  keywordId: "keyword-1",
  locationCode: 2840,
  languageCode: "en",
  device: "desktop" as const,
  targetDomain: "example.com",
  depth: 20,
};

function organicPage(
  links: string[],
  extras: Record<string, unknown> = {},
): Response {
  return new Response(
    JSON.stringify({
      search_metadata: { status: "Success" },
      organic_results: links.map((link, index) => ({
        position: index + 1,
        link,
      })),
      ...extras,
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

function scrapingDogPage(
  links: string[],
  extras: Record<string, unknown> = {},
): Response {
  return new Response(
    JSON.stringify({
      search_information: {
        organic_results_state: "Results for exact spelling",
      },
      organic_results: links.map((link, index) => ({
        rank: index + 1,
        link,
        title: index === 0 ? "Roof garden" : undefined,
      })),
      ...extras,
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

describe("SerpApi rank tracking", () => {
  it("extracts the first related block during the existing organic lookup without another search", async () => {
    const send = vi
      .fn()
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
      .fn()
      .mockResolvedValueOnce(Response.json({ ok: true }))
      .mockResolvedValueOnce(new Response("not a service"));
    vi.stubGlobal("fetch", fetchMock);
    expect(await checkIranRankServiceHealth()).toMatchObject({ ok: true });
    expect(await checkIranRankServiceHealth()).toMatchObject({ ok: false });
    const [url, options] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe("https://iran.example/health");
    expect(options).not.toHaveProperty("headers");
    expect(options).not.toHaveProperty("body");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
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
        .fn()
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
      .fn()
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

  it("uses the project SerpApi key and records internal usage on Vercel", async () => {
    vi.stubEnv("VERCEL", "1");
    mocks.getOptionalEnvValue.mockImplementation((name: string) =>
      name === "SERPAPI_API_KEY"
        ? Promise.resolve("secret")
        : Promise.resolve(undefined),
    );
    mocks.isHostedServerAuthMode.mockResolvedValue(true);
    mocks.getOrCreateOrganizationCustomer.mockResolvedValue({
      id: "customer-1",
    });
    mocks.assertUsageCreditsAvailable.mockResolvedValue({
      monthlyRemaining: 10,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(organicPage(["https://example.com/result"])),
    );

    const client = createSerpApiRankClient({
      userId: "user-1",
      userEmail: "owner@example.com",
      organizationId: "org-1",
    });
    const result = await client.rankCheck(input);

    expect(result.position).toBe(1);
    expect(mocks.assertUsageCreditsAvailable).toHaveBeenCalledWith(
      "customer-1",
      expect.objectContaining({ userId: "user-1" }),
    );
    expect(mocks.trackUsageCreditSpend).toHaveBeenCalledWith(
      expect.objectContaining({ customerId: "customer-1", costUsd: 0.025 }),
    );
  });

  it("uses Scrapingdog for countries outside Iran", async () => {
    mocks.getOptionalEnvValue.mockImplementation((name: string) =>
      name === "SCRAPINGDOG_API_KEY"
        ? Promise.resolve("dog-secret")
        : Promise.resolve("serp-secret"),
    );
    mocks.isHostedServerAuthMode.mockResolvedValue(false);
    const fetchMock = vi
      .fn()
      .mockResolvedValue(scrapingDogPage(["https://example.com/result"]));
    vi.stubGlobal("fetch", fetchMock);

    const client = createSerpApiRankClient({
      userId: "user-1",
      userEmail: "owner@example.com",
      organizationId: "org-1",
    });
    const result = await client.rankCheck({
      ...input,
      languageCode: "en",
      locationCode: 2840,
    });

    expect(result.position).toBe(1);
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.origin + url.pathname).toBe(
      "https://api.scrapingdog.com/google",
    );
    expect(url.searchParams.get("country")).toBe("us");
    expect(url.searchParams.get("language")).toBe("en");
  });

  it("routes Iran rank checks to the Playwright service", async () => {
    mocks.getOptionalEnvValue.mockImplementation((name: string) => {
      if (name === "IRAN_SERP_API_URL")
        return Promise.resolve("https://iran-serp.example/search");
      if (name === "IRAN_SERP_API_SECRET") return Promise.resolve("shared");
      if (name === "SCRAPINGDOG_API_KEY") return Promise.resolve("dog-secret");
      return Promise.resolve(undefined);
    });
    mocks.isHostedServerAuthMode.mockResolvedValue(false);
    const fetchMock = vi.fn().mockResolvedValue(
      organicPage(["https://example.com/iran-result"], {
        pages_used: 1,
        serp_features: ["organic", "local"],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const client = createSerpApiRankClient({
      userId: "user-1",
      userEmail: "owner@example.com",
      organizationId: "org-1",
    });
    const result = await client.rankCheck({
      ...input,
      keyword: "روف گاردن",
      languageCode: "fa",
      locationCode: 2364,
    });

    expect(result.position).toBe(1);
    expect(result.serpFeatures).toContain("local");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "https://iran-serp.example/search",
    );
    expect(fetchMock.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ Authorization: "Bearer shared" }),
      }),
    );
  });

  it("maps a direct Iran Playwright result", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          organicPage(
            ["https://other.test", "https://example.com/right-page"],
            { pages_used: 2 },
          ),
        ),
    );

    const result = await fetchIranPlaywrightRankCheck(
      "https://iran-serp.example/search",
      undefined,
      { ...input, locationCode: 2364, languageCode: "fa" },
    );

    expect(result.searchesUsed).toBe(2);
    expect(result.data.position).toBe(2);
    expect(result.data.url).toBe("https://example.com/right-page");
  });

  it.each(["desktop", "mobile"] as const)(
    "fetches a live Iran organic rank for %s through the configured DataForSEO API",
    async (device) => {
      mocks.getOptionalEnvValue.mockImplementation(async (name: string) =>
        name === "DATAFORSEO_API_KEY" ? "dataforseo-key" : undefined,
      );
      mocks.isHostedServerAuthMode.mockResolvedValue(true);
      mocks.getOrCreateOrganizationCustomer.mockResolvedValue({
        id: "customer-1",
      });
      mocks.assertUsageCreditsAvailable.mockResolvedValue({
        monthlyRemaining: 10,
      });
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
        Response.json({
          status_code: 20000,
          tasks: [
            {
              status_code: 20000,
              cost: 0.002,
              path: ["v3", "serp", "google", "organic", "live", "advanced"],
              result: [
                {
                  items: [
                    { type: "paid", domain: "example.com", rank_group: 1 },
                    {
                      type: "organic",
                      domain: "example.com",
                      rank_group: 3,
                      rank_absolute: 7,
                      url: "https://example.com/roof",
                    },
                  ],
                },
              ],
            },
          ],
        }),
      );
      vi.stubGlobal("fetch", fetchMock);
      const client = createSerpApiRankClient({
        userId: "user-1",
        userEmail: "owner@example.com",
        organizationId: "org-1",
      });

      await expect(
        client.rankCheck({
          ...input,
          keyword: "روف گاردن",
          locationCode: 2364,
          languageCode: "fa",
          device,
        }),
      ).resolves.toMatchObject({
        position: 3,
        url: "https://example.com/roof",
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, options] = fetchMock.mock.calls[0]!;
      expect(url).toBe(
        "https://api.dataforseo.com/v3/serp/google/organic/live/advanced",
      );
      expect(JSON.parse(String(options?.body))).toEqual([
        expect.objectContaining({
          location_code: 2364,
          language_code: "fa",
          device,
        }),
      ]);
      expect(mocks.trackUsageCreditSpend).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          creditFeature: "rank_tracking",
          costUsd: 0.002,
          properties: expect.objectContaining({ provider: "dataforseo" }),
        }),
      );
    },
  );

  it("recovers from an explicit DataForSEO HTTP 402 only through the configured Iran service", async () => {
    const creds: Record<string, string> = {
      DATAFORSEO_API_KEY: "test",
      IRAN_SERP_API_URL: "https://iran-serp.example/search",
      IRAN_SERP_API_SECRET: "test",
    };
    mocks.getOptionalEnvValue.mockImplementation(
      async (name: string) => creds[name],
    );
    mocks.isHostedServerAuthMode.mockResolvedValue(false);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 402 }))
      .mockImplementation(async () =>
        organicPage(["https://example.com/iran"], { pages_used: 1 }),
      );
    vi.stubGlobal("fetch", fetchMock);
    const client = createSerpApiRankClient({
      userId: "u",
      userEmail: "a@example.com",
      organizationId: "o",
    });
    for (const device of ["desktop", "mobile"] as const) {
      await expect(
        client.rankCheck({
          ...input,
          locationCode: 2364,
          languageCode: "fa",
          device,
        }),
      ).resolves.toMatchObject({ position: 1 });
    }
    expect(fetchMock.mock.calls.map((args) => args[0])).toEqual([
      "https://api.dataforseo.com/v3/serp/google/organic/live/advanced",
      creds.IRAN_SERP_API_URL,
      creds.IRAN_SERP_API_URL,
    ]);
  });

  it("shows a provider billing failure without substituting a different country's results", async () => {
    mocks.getOptionalEnvValue.mockImplementation(async (name: string) =>
      name === "DATAFORSEO_API_KEY" ? "test" : undefined,
    );
    mocks.isHostedServerAuthMode.mockResolvedValue(false);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 402 }));
    vi.stubGlobal("fetch", fetchMock);
    const client = createSerpApiRankClient({
      userId: "u",
      userEmail: "a@example.com",
      organizationId: "o",
    });
    await expect(
      client.rankCheck({ ...input, locationCode: 2364 }),
    ).rejects.toThrow("HTTP 402");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("identifies an unresolvable Iran service without exposing the private address", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockRejectedValue(
          new TypeError("fetch failed", { cause: { code: "ENOTFOUND" } }),
        ),
    );
    await expect(
      fetchIranPlaywrightRankCheck("https://private.example/search", "test", {
        ...input,
        locationCode: 2364,
      }),
    ).rejects.toThrow("DNS");
  });

  it("propagates a Google challenge without charging or falling back to another provider", async () => {
    mocks.getOptionalEnvValue.mockImplementation(async (name: string) => {
      if (name === "IRAN_SERP_API_URL")
        return "https://iran-serp.example/search";
      return name === "IRAN_SERP_API_SECRET" ? "test-secret" : undefined;
    });
    mocks.isHostedServerAuthMode.mockResolvedValue(true);
    mocks.getOrCreateOrganizationCustomer.mockResolvedValue({
      id: "customer-1",
    });
    mocks.assertUsageCreditsAvailable.mockResolvedValue({
      monthlyRemaining: 10,
    });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error_code: "GOOGLE_CHALLENGE" }), {
        status: 503,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const client = createSerpApiRankClient({
      userId: "user-1",
      userEmail: "owner@example.com",
      organizationId: "org-1",
    });
    await expect(
      client.rankCheck({ ...input, locationCode: 2364 }),
    ).rejects.toBeInstanceOf(IranGoogleChallengeError);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(mocks.trackUsageCreditSpend).not.toHaveBeenCalled();
  });

  it("paginates Scrapingdog results", async () => {
    const fetchMock = vi
      .fn()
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
      .fn()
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
      .fn()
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
    const fetchMock = vi.fn().mockResolvedValue(Response.json([]));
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
        .fn()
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
      .fn()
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
        .fn()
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

  it("paginates and converts page-relative positions to absolute rank", async () => {
    const firstPage = Array.from(
      { length: 10 },
      (_, index) => "https://other" + index + ".test/",
    );
    const fetchMock = vi
      .fn()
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
      .fn()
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
        .fn()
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
      .fn()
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
    const fetchMock = vi.fn().mockResolvedValueOnce(
      organicPage(results, {
        serpapi_pagination: { next: "https://serpapi.com/search.json?start=8" },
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
      .fn()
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
