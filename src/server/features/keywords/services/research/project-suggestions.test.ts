import { it, expect, vi } from "vitest";
import { projectSuggestions } from "./project-suggestions";
const { store } = vi.hoisted(() => ({ store: new Map<string, string[]>() }));
vi.mock("@/server/lib/r2-cache", () => ({
  buildCacheKey: async (prefix: string, data: object) =>
    prefix + JSON.stringify(data),
  CACHE_TTL: { researchResult: 86400 },
  getCached: async (key: string) => store.get(key),
  setCached: async (key: string, data: string[]) => store.set(key, data),
}));
it("keeps observed public suggestions independent per project, country and language", async () => {
  let response = "قیمت لوله کشی";
  const requests: string[] = [];
  vi.stubGlobal("fetch", async (url: URL) => {
    requests.push(
      url.searchParams.get("gl") + "-" + url.searchParams.get("hl"),
    );
    return Response.json(["", [response, "روف گاردن"]]);
  });
  try {
    const a = { projectId: "one", locationCode: 2364, languageCode: "fa" };
    const seed = "لوله کشی";
    expect(await projectSuggestions(a, seed)).toEqual([response]);
    response = "آموزش لوله کشی";
    expect(await projectSuggestions({ ...a, projectId: "two" }, seed)).toEqual([
      response,
    ]);
    expect(await projectSuggestions(a, "لوله‌كشي")).toEqual(["قیمت لوله کشی"]);
    expect(requests).toHaveLength(22);
    expect(requests.every((r) => r === "ir-fa")).toBe(true);
    await projectSuggestions(
      { ...a, locationCode: 2840, languageCode: "en" },
      seed,
    );
    expect(requests.slice(22)).toEqual(["us-en", "us-en"]);
    expect(store.size).toBe(3);
    expect(await projectSuggestions(a, "someone@example.com")).toEqual([]);
  } finally {
    vi.unstubAllGlobals();
  }
});
it("doesn't cache a synthetic idea on an empty Google result", async () => {
  vi.stubGlobal("fetch", async () => Response.json(["", []]));
  try {
    const previous = store.size;
    expect(
      await projectSuggestions({ projectId: "three" }, "لوله کشی"),
    ).toEqual([]);
    expect(store.size).toBe(previous);
  } finally {
    vi.unstubAllGlobals();
  }
});
