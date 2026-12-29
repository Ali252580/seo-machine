import { storedField } from "../storedFields";
import { afterEach, expect, it, vi } from "vitest";
import { searchArticleSources } from "./searchArticleSources";

const billing = vi.hoisted(() => ({
  check: vi.fn(),
  spend: vi.fn<(input: { costUsd: number }) => Promise<unknown>>(),
}));
vi.mock("@/server/billing/subscription", () => ({
  checkUsageCreditsDepleted: billing.check,
  trackUsageCreditSpend: billing.spend,
}));

const customer = {
  userId: "u",
  organizationId: "org",
  userEmail: "u@example.test",
};
const market = { locationCode: 2364, languageCode: "fa" };

afterEach(() => vi.unstubAllGlobals());

it("does not charge the wallet for a failed web search", async () => {
  billing.check.mockResolvedValue({ depleted: false, monthlyRemaining: 200 });
  billing.spend.mockClear();
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      Response.json({
        usage: { input_tokens: 100, output_tokens: 20 },
        output: [
          {
            type: "web_search_call",
            status: "failed",
            action: { type: "search" },
          },
        ],
      }),
    ),
  );
  await expect(
    searchArticleSources("test", "روف گاردن", market, customer),
  ).rejects.toMatchObject({ code: "OPENAI_SEARCH_UNAVAILABLE" });
  expect(billing.spend).not.toHaveBeenCalled();
});

it("charges the search to the project and accepts only public URL citations", async () => {
  billing.check.mockResolvedValue({ depleted: false, monthlyRemaining: 100 });
  const fetchWeb = vi
    .fn<(url: string, request: { body: string }) => Promise<Response>>()
    .mockResolvedValue(
      Response.json({
        usage: {
          input_tokens: 1000,
          output_tokens: 100,
          input_tokens_details: { cached_tokens: 100 },
        },
        output: [
          { type: "web_search_call", action: { type: "search" } },
          {
            type: "message",
            content: [
              {
                type: "output_text",
                text: "EN: garden irrigation\nSources",
                annotations: [
                  {
                    type: "url_citation",
                    url: "https://example.org/guide#section",
                    title: "Guide",
                  },
                  {
                    type: "url_citation",
                    url: "javascript:alert(1)",
                    title: "Invalid",
                  },
                  {
                    type: "url_citation",
                    url: "https://user:pass@example.org/document",
                  },
                  { type: "other", url: "https://example.org/not-a-source" },
                ],
              },
            ],
          },
        ],
      }),
    );
  vi.stubGlobal("fetch", fetchWeb);

  expect(
    await searchArticleSources("test-key", "آبیاری", market, customer),
  ).toEqual([
    {
      url: "https://example.org/guide",
      title: "Guide",
      referringDomains: null,
      translatedTopic: "garden irrigation",
    },
  ]);
  const [url, request] = fetchWeb.mock.calls[0];
  expect(url).toBe("https://api.openai.com/v1/responses");
  expect(JSON.parse(request.body)).toMatchObject({
    model: "gpt-5.4-mini",
    max_tool_calls: 2,
    tools: [{ type: "web_search", external_web_access: true }],
    tool_choice: "required",
    include: ["web_search_call.action.sources"],
    store: false,
  });
  const prompt = storedField(request.body, "input");
  if (typeof prompt !== "string") throw new Error("Missing prompt");
  expect(JSON.parse(prompt)).toMatchObject({
    country: "ir",
    language: "fa",
  });
  expect(billing.spend.mock.lastCall?.[0]).toMatchObject({
    customerId: "org",
    creditFeature: "agent",
  });
  expect(billing.spend.mock.lastCall?.[0]?.costUsd).toBeCloseTo(0.0111325, 8);
});

it("does not search when project credits are depleted", async () => {
  billing.check.mockResolvedValue({ depleted: true, monthlyRemaining: 0 });
  const fetchWeb = vi.fn();
  vi.stubGlobal("fetch", fetchWeb);

  await expect(
    searchArticleSources("test-key", "آبیاری", market, customer),
  ).rejects.toMatchObject({ code: "INSUFFICIENT_CREDITS" });
  expect(fetchWeb).not.toHaveBeenCalled();
});

it("does not contact OpenAI when one required search already exceeds the wallet", async () => {
  billing.check.mockResolvedValue({ depleted: false, monthlyRemaining: 1 });
  const fetchWeb = vi.fn();
  vi.stubGlobal("fetch", fetchWeb);
  await expect(
    searchArticleSources("test", "روف گاردن", market, customer),
  ).rejects.toMatchObject({ code: "INSUFFICIENT_CREDITS" });
  expect(fetchWeb).not.toHaveBeenCalled();
});
it("adds consulted sources to citations without duplicating tracking URLs, raw model text or charging extra", async () => {
  billing.check.mockResolvedValue({ depleted: false, monthlyRemaining: 200 });
  billing.spend.mockClear();
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      Response.json({
        usage: { input_tokens: 140, output_tokens: 78 },
        output: [
          {
            type: "web_search_call",
            status: "completed",
            action: {
              type: "search",
              sources: [
                {
                  type: "url",
                  url: "https://site.ir/a?utm_source=openai#example",
                },
                { type: "url", url: "https://university.edu/b" },
                { type: "url", url: "javascript:alert(1)" },
              ],
            },
          },
          {
            type: "message",
            content: [
              {
                type: "output_text",
                text: "EN: roof garden\nhttps://ignored.com",
                annotations: [
                  {
                    type: "url_citation",
                    url: "https://site.ir/a",
                    title: "روف گاردن چیست؟",
                  },
                ],
              },
            ],
          },
        ],
      }),
    ),
  );
  const refs = await searchArticleSources(
    "test",
    "روف گاردن",
    market,
    customer,
  );
  expect(refs.map((r) => r.url)).toEqual([
    "https://site.ir/a",
    "https://university.edu/b",
  ]);
  expect(refs[0].title).toBe("روف گاردن چیست؟");
  expect(refs[1].translatedTopic).toBe("roof garden");
  expect(billing.spend).toHaveBeenCalledTimes(1);
});
it.each([
  [401, "invalid_api_key", "OPENAI_SEARCH_CONFIG"],
  [429, "insufficient_quota", "OPENAI_SEARCH_QUOTA"],
  [429, "rate_limit_exceeded", "RATE_LIMITED"],
  [500, "unknown", "OPENAI_SEARCH_UNAVAILABLE"],
] as const)(
  "distinguishes upstream %s/%s from project credits",
  async (status, code, expected) => {
    billing.check.mockResolvedValue({ depleted: false, monthlyRemaining: 200 });
    billing.spend.mockClear();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json({ error: { code } }, { status })),
    );
    await expect(
      searchArticleSources("test", "روف گاردن", market, customer),
    ).rejects.toMatchObject({ code: expected });
    expect(billing.spend).not.toHaveBeenCalled();
  },
);
