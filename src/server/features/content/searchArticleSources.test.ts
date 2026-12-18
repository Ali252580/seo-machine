import { afterEach, expect, it, vi } from "vitest";
import { searchArticleSources } from "./searchArticleSources";

const billing = vi.hoisted(() => ({ check: vi.fn(), spend: vi.fn() }));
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

it("charges the search to the project and accepts only public URL citations", async () => {
  billing.check.mockResolvedValue({ depleted: false, monthlyRemaining: 10 });
  const fetchWeb = vi.fn().mockResolvedValue(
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
    tools: [{ type: "web_search" }],
    store: false,
  });
  expect(JSON.parse(JSON.parse(request.body).input)).toMatchObject({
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
