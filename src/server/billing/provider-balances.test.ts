import { it, expect, vi, afterEach } from "vitest";
import { getProviderBalances } from "./provider-balances";
const values = vi.hoisted(() => new Map<string, string>());
vi.mock("@/server/lib/runtime-env", () => ({
  getOptionalEnvValue: (name: string) => values.get(name),
}));
vi.mock("@/server/lib/dataforseo/appendix", () => ({ fetchUserData: vi.fn() }));
afterEach(() => {
  vi.unstubAllGlobals();
  values.clear();
});
it("distinguishes zero from missing data and never sends SerpApi credentials to the client", async () => {
  values.set("SERPAPI_API_KEY", "test-primary");
  values.set(
    "SERPAPI_FALLBACK_KEYS",
    "test-primary,test-spare,test-spare\ntest-empty",
  );
  values.set("OPENAI_API_KEY", "test-model");
  const send = vi.fn(async (url: URL) => {
    const key = url.searchParams.get("api_key");
    return Response.json(
      key === "test-empty"
        ? {}
        : {
            api_key: key,
            total_searches_left: key === "test-primary" ? 0 : 15,
            this_month_usage: 5,
          },
    );
  });
  vi.stubGlobal("fetch", send);
  const rows = await getProviderBalances();
  const serp = rows.filter((r) => r.name.startsWith("SerpApi"));
  expect(serp).toHaveLength(3);
  expect(send).toHaveBeenCalledTimes(3);
  expect(serp[0]).toMatchObject({ status: "available", remaining: 0 });
  expect(serp[1]).toMatchObject({ status: "available", remaining: 15 });
  expect(serp[2].status).toBe("unavailable");
  expect(rows.find((r) => r.name === "OpenAI")?.status).toBe("unsupported");
  expect(JSON.stringify(rows)).not.toContain("test-");
});
