import { it, expect, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import {
  recentStudy,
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
  search: vi.fn(async () => ({ items: [], source: "web" })),
  read: vi.fn(async () => ({ references: [], attempted: 0, topics: [] })),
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
