import { it, expect, vi } from "vitest";
import { getClusterGoogleIdeas } from "./contentClusters";
const mock = vi.hoisted(() => ({
  clusters: vi.fn(),
  pages: vi.fn(),
  suggest: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    middleware: () => ({
      validator: (schema: { parse: (x: unknown) => unknown }) => ({
        handler:
          (handler: (x: unknown) => unknown) =>
          ({ data }: { data: unknown }) =>
            handler({
              data: schema.parse(data),
              context: {
                projectId: "authorized",
                project: {
                  domain: "alpha.test",
                  locationCode: 2364,
                  languageCode: "fa",
                },
              },
            }),
      }),
    }),
  }),
}));
vi.mock("./middleware", () => ({ requireProjectContext: [] }));
vi.mock("@/server/auth/org-gate", () => ({}));
vi.mock("@/server/features/content/contentClusters", () => ({
  readContentClusters: mock.clusters,
  readDiscoveredPages: mock.pages,
}));
vi.mock("@/server/features/content/discoverClusterPages", () => ({}));
vi.mock("@/server/features/content/importClusterPages", () => ({}));
vi.mock("@/server/lib/scrape", () => ({}));
vi.mock(
  "@/server/features/keywords/services/research/project-suggestions",
  () => ({ projectSuggestions: mock.suggest }),
);
it("checks membership and host before looking up the authorized project's public pillar", async () => {
  const pillar = "https://alpha.test/main";
  const other = "https://other.test/main";
  const run = (url: string) =>
    getClusterGoogleIdeas({ data: { projectId: "untrusted", pillar: url } });
  mock.clusters.mockResolvedValue(
    [pillar, other].map((url) => ({
      pillar: { url, title: "لوله کشی ساختمان و روش نگهداری در زمستان" },
      pages: [],
    })),
  );
  await expect(run(other)).rejects.toThrow();
  await expect(run("https://alpha.test/unsaved")).rejects.toThrow();
  expect(mock.suggest).not.toHaveBeenCalled();
  mock.pages.mockResolvedValue([
    {
      url: pillar,
      title: "عنوان",
      gsc: { terms: ["اطلاعات خصوصی", "لوله کشی ساختمان"] },
    },
    { url: other, title: "قیمت لوله کشی ساختمان" },
  ]);
  mock.suggest.mockResolvedValue(["قیمت لوله کشی ساختمان"]);
  expect(await run(pillar)).toEqual([
    { phrase: "قیمت لوله کشی ساختمان", action: "topic" },
  ]);
  expect(mock.clusters).toHaveBeenCalledWith("authorized");
  expect(mock.pages).toHaveBeenCalledWith("authorized");
  expect(mock.suggest).toHaveBeenCalledWith(
    { projectId: "authorized", locationCode: 2364, languageCode: "fa" },
    "لوله کشی ساختمان",
  );
});
