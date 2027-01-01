import { it, expect, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import {
  recentStudy,
  readForOutline,
  distinctReferenceSites,
  pillarStudyKey,
  searchSources,
  studySources,
} from "./researchQueries";
it("rejects duplicate hosts before a manual research request", () => {
  expect(
    distinctReferenceSites(["https://a.com/post", "https://www.a.com/guide"]),
  ).toBe(false);
  expect(
    distinctReferenceSites(["https://a.com/post", "https://b.com/guide"]),
  ).toBe(true);
});
const calls = vi.hoisted(() => ({
  search: vi.fn(async () => ({
    items: Array<{ url: string; title: string }>(),
    source: "web",
  })),
  read: vi.fn(async () => ({
    references: Array<{ url?: string }>(),
    attempted: 0,
    topics: [],
  })),
}));
vi.mock("@/serverFunctions/webResearch", () => ({
  searchArticleEvidence: calls.search,
  readArticleReferences: calls.read,
}));
it("scopes paid and project-only research, coalesces concurrent work and separates selected sources", async () => {
  const c = new QueryClient();
  await Promise.all([
    searchSources(c, "a", "roof"),
    searchSources(c, "a", "roof"),
  ]);
  await searchSources(c, "b", "roof");
  await searchSources(c, "a", "roof", true);
  expect(calls.search).toHaveBeenCalledTimes(3);
  expect(calls.search).toHaveBeenLastCalledWith({
    data: { projectId: "a", keyword: "roof", projectOnly: true },
  });
  await studySources(c, "a", "roof", []);
  await studySources(c, "a", "roof", [], ["https://a.org"]);
  expect(calls.read).toHaveBeenCalledTimes(2);
  c.clear();
});
it("does not reuse partial, stale or cross-project pillar research", () => {
  const c = new QueryClient();
  const key = pillarStudyKey("a", "روف گاردن");
  const enough = { reading: { references: [{}, {}] } };
  c.setQueryData(key, { reading: { references: [{}] } });
  expect(recentStudy(c, "a", "روف گاردن")).toBeUndefined();
  c.setQueryData(key, enough);
  expect(recentStudy(c, "b", "روف گاردن")).toBeUndefined();
  expect(recentStudy(c, "a", "روف گاردن")).toBeDefined();
  c.setQueryData(key, enough, { updatedAt: Date.now() - 901000 });
  expect(recentStudy(c, "a", "روف گاردن")).toBeUndefined();
  c.clear();
});

it("separates manually translated topics in the reading cache", async () => {
  const client = new QueryClient();
  const selected = ["https://example.org/roof"];
  await studySources(client, "a", "بام", [], {
    selected,
    translatedTopic: "green roof",
  });
  await studySources(client, "a", "بام", [], {
    selected,
    translatedTopic: "roof gardens",
  });
  expect(calls.read).toHaveBeenLastCalledWith({
    data: {
      projectId: "a",
      keyword: "بام",
      selected,
      translatedTopic: "roof gardens",
      results: [],
    },
  });
  client.clear();
});

it("reuses selected foreign sources in outline design without a paid discovery", async () => {
  const c = new QueryClient();
  const selected = ["https://one.org/a", "https://two.org/b"];
  const searchCount = calls.search.mock.calls.length;
  const readCount = calls.read.mock.calls.length;
  await studySources(c, "p", "بام", [], {
    selected,
    translatedTopic: "green roof",
  });
  await readForOutline(c, "p", "بام", [], {
    selected,
    translatedTopic: " green roof ",
  });
  expect(calls.read.mock.calls.length).toBe(readCount + 1);
  expect(calls.search.mock.calls.length).toBe(searchCount);
  c.clear();
});
it("supplements a thin automatic result from project-only research", async () => {
  const c = new QueryClient();
  await readForOutline(c, "p", "بام", [], {
    selected: [],
    translatedTopic: "",
  });
  expect(calls.search).toHaveBeenLastCalledWith({
    data: { projectId: "p", keyword: "بام", projectOnly: true },
  });
  c.clear();
});

it("uses a recovered pair from local competitor results without repeating public search", async () => {
  const client = new QueryClient();
  const readCount = calls.read.mock.calls.length;
  calls.search.mockResolvedValueOnce({
    items: [{ url: "https://rival.org/article", title: "رادیاتور" }],
    source: "web",
  });
  calls.read
    .mockResolvedValueOnce({ references: [], attempted: 1, topics: [] })
    .mockResolvedValueOnce({
      references: [{}, {}],
      attempted: 3,
      topics: [],
    });
  const r = await readForOutline(client, "p", "رادیاتور", [], {
    selected: [],
    translatedTopic: "",
  });
  expect(r.references.length).toBe(2);
  expect(calls.read.mock.calls.length).toBe(readCount + 2);
  expect(calls.search).toHaveBeenLastCalledWith({
    data: { projectId: "p", keyword: "رادیاتور", projectOnly: true },
  });
  client.clear();
});
