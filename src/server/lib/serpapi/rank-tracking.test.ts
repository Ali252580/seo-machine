import { it, expect, vi, describe } from "vitest";
import { input, organicPage, scrapingDogPage, mocks } from "./rank-fixtures";
import {
  createSerpApiRankClient,
  fetchIranPlaywrightRankCheck,
} from "./rank-tracking";
import { IranGoogleChallengeError } from "./iran-playwright-client";

describe("Rank providers", () => {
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
      .fn<(url: string | URL, options?: RequestInit) => Promise<Response>>()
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
    const fetchMock = vi
      .fn<(url: string | URL, options?: RequestInit) => Promise<Response>>()
      .mockResolvedValue(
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
        headers: objectContaining({ Authorization: "Bearer shared" }),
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
      const [url, options] = fetchMock.mock.calls[0];
      expect(url).toBe(
        "https://api.dataforseo.com/v3/serp/google/organic/live/advanced",
      );
      if (typeof options?.body !== "string") throw Error("Expected JSON");
      expect(JSON.parse(options.body)).toEqual([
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
          properties: objectContaining({ provider: "dataforseo" }),
        }),
      );
    },
  );
});
describe("Provider errors", () => {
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
      .fn<(url: string | URL, options?: RequestInit) => Promise<Response>>()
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
      .fn<(url: string | URL, options?: RequestInit) => Promise<Response>>()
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
    const fetchMock = vi
      .fn<(url: string | URL, options?: RequestInit) => Promise<Response>>()
      .mockResolvedValue(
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
});
function objectContaining(value: object): unknown {
  return expect.objectContaining(value);
}
