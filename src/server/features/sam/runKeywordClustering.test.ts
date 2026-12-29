import { it, vi, expect, beforeEach } from "vitest";
import { runKeywordClustering } from "./runKeywordClustering";
const api = vi.hoisted(() => ({
  generateText: vi.fn(),
  saveMap:
    vi.fn<
      (
        project: string,
        user: string,
        groups: { pillar: { url: string }; pages: unknown[] }[],
      ) => Promise<unknown>
    >(),
  readContentClusters: vi.fn(),
  readDiscoveredPages: vi.fn(),
  getProjectContext: vi.fn(),
  getSavedKeywords: vi.fn(),
  getConnection: vi.fn(),
  getPerformance: vi.fn(),
}));
vi.mock("ai", () => ({
  generateText: api.generateText,
  Output: { object: () => ({}) },
}));
vi.mock("@/server/features/content/contentClusters", () => api);
vi.mock(
  "@/server/features/project-context/services/ProjectContextService",
  () => ({ ProjectContextService: api }),
);
vi.mock("@/server/features/gsc/services/GscService", () => ({
  GscService: api,
}));
vi.mock("@/server/features/keywords/services/KeywordResearchService", () => ({
  KeywordResearchService: api,
}));
vi.mock("@/server/billing/subscription", () => ({}));
vi.mock("@/server/lib/openrouter-cost", () => ({}));
const page = (id: string) => ({ title: id, url: "https://example.org/" + id });
const group = { pillar: 0, members: [1], topic: "تعمیر پکیج" };
const plan = (groups: unknown[]) =>
  api.generateText.mockResolvedValue({
    text: JSON.stringify({ groups }),
    finishReason: "stop",
  });
const run = (save = true) =>
  runKeywordClustering({
    projectId: "p",
    domain: "example.org",
    customer: {
      organizationId: "org",
      userId: "user",
      userEmail: "user@example.org",
      projectId: "p",
    },
    textModel: { provider: "openai", model: vi.fn() },
    used: [],
    beforeCall: async () => {},
    canSave: async () => save,
  });
beforeEach(() => {
  vi.clearAllMocks();
  api.getProjectContext.mockResolvedValue({ keyPages: [] });
  api.getConnection.mockResolvedValue(null);
  api.getSavedKeywords.mockResolvedValue({ rows: [{ keyword: group.topic }] });
  api.readContentClusters.mockResolvedValue([]);
  api.readDiscoveredPages.mockResolvedValue([
    page("a"),
    page("a/"),
    page("cart"),
    { ...page("x"), bodyKind: "thin" },
    { ...page("y"), url: "https://other.org/page" },
    page("b"),
  ]);
  api.saveMap.mockResolvedValue({ status: "saved" });
  plan([group]);
});
it("creates a first map from known pages without optional GSC", async () => {
  expect((await run()).status).toBe("reviewed");
  expect(api.saveMap).toHaveBeenCalledWith(
    "p",
    [],
    [
      {
        pillar: { ...page("a"), pillarTopics: [group.topic] },
        pages: [page("b")],
      },
    ],
    "sam",
  );
});
it("preserves old groups and skips occupied URLs on repeat runs", async () => {
  const old = [{ pillar: page("c"), pages: [page("d")] }];
  api.readContentClusters.mockResolvedValue(old);
  await run();
  expect(api.saveMap.mock.calls[0][2][0]).toEqual(old[0]);
  api.readContentClusters.mockResolvedValue(api.saveMap.mock.calls[0][2]);
  await run();
  expect(api.generateText).toHaveBeenCalledTimes(1);
  expect(api.saveMap).toHaveBeenCalledTimes(1);
});
it("does not claim a concurrent write succeeded", async () => {
  api.saveMap.mockResolvedValue({ status: "stale" });
  expect((await run()).status).toBe("partial");
});
it("returns a proposal when writing is disabled", async () => {
  expect((await run(false)).report).toContain(page("b").url);
  expect(api.saveMap).not.toHaveBeenCalled();
});
it("rejects unknown and repeated ids and empty clusters", async () => {
  plan([[0], [99], []].map((members) => ({ ...group, members })));
  expect((await run()).status).toBe("partial");
  expect(api.saveMap).not.toHaveBeenCalled();
});
it("does not pay without evidence", async () => {
  api.getSavedKeywords.mockResolvedValue({ rows: [] });
  expect((await run()).status).toBe("needs_input");
  expect(api.generateText).not.toHaveBeenCalled();
});
it("uses GSC alone and avoids reusing pages across groups", async () => {
  const siteUrl = "sc-domain:example.org";
  api.getConnection.mockResolvedValue({ siteUrl });
  api.getPerformance.mockResolvedValue({
    siteUrl,
    rows: [{ keys: [group.topic, page("a").url] }],
  });
  api.getSavedKeywords.mockResolvedValue({ rows: [] });
  plan([group, group]);
  expect((await run()).status).toBe("reviewed");
  expect(api.saveMap.mock.calls[0][2]).toHaveLength(1);
});

it("keeps distinct members, reserves later pillars and excludes alternate URLs with identical titles", async () => {
  api.readDiscoveredPages.mockResolvedValue([
    page("a"),
    page("b"),
    { ...page("alias"), title: "b" },
    page("c"),
    page("d"),
  ]);
  plan([
    { ...group, members: [1, 1, 2] },
    { pillar: 2, members: [1, 3], topic: "رفع نشتی" },
  ]);
  expect((await run()).status).toBe("reviewed");
  const groups = api.saveMap.mock.calls[0][2];
  expect(groups[0].pages).toEqual([page("b")]);
  expect(groups[1].pillar.url).toBe(page("c").url);
  expect(groups[1].pages).toEqual([page("d")]);
});
it("flags a fabricated ID but retains the real page", async () => {
  plan([{ ...group, members: [1, 99] }]);
  expect((await run()).status).toBe("partial");
  expect(api.saveMap.mock.calls[0][2][0].pages).toEqual([page("b")]);
});
