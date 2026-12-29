import { afterEach, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  assertUsageCreditsAvailable: vi.fn(),
  getOrCreateOrganizationCustomer: vi.fn(),
  trackUsageCreditSpend: vi.fn(),
  getOptionalEnvValue: vi.fn(),
  isHostedServerAuthMode: vi.fn(),
}));

export { mocks };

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

export const input = {
  keyword: "rank tracker",
  keywordId: "keyword-1",
  locationCode: 2840,
  languageCode: "en",
  device: "desktop" as const,
  targetDomain: "example.com",
  depth: 20,
};

export function organicPage(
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

export function scrapingDogPage(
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

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
