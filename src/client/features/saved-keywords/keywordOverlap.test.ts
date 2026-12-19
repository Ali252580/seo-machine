import { QueryClient } from "@tanstack/react-query";
import { it, expect } from "vitest";
import { cachedKeywordOverlap } from "./keywordOverlap";

const market = { locationCode: 2364, languageCode: "fa" };
const terms = ["هدف", "راهنمای هدف"].map((keyword, i) => ({
  ...market,
  id: String(i),
  keyword,
}));
function add(
  client: QueryClient,
  i: number,
  projectId = "a",
  code = 2364,
  { shared = 3, size = 10 } = {},
) {
  const phrase = terms[i].keyword;
  const items = Array.from({ length: size }, (_, n) => ({
    rank: n + 1,
    url:
      "https://site.test/" +
      (n < shared ? "" : i + "-") +
      n +
      (i ? "/?utm_source=x" : ""),
  }));
  client.setQueryData(["serpAnalysis", projectId, phrase, code, 20], {
    requestedKeyword: phrase,
    items,
  });
}
it("uses unique page URLs and ignores tracking parameters", () => {
  const client = new QueryClient();
  add(client, 0);
  add(client, 1);
  expect(cachedKeywordOverlap(client, "a", market, terms).get("1")).toEqual({
    phrase: "هدف",
    count: 3,
  });
});
it("never combines projects or markets or counts weak, incomplete or deeper matches", () => {
  const client = new QueryClient();
  add(client, 0);
  add(client, 1, "b");
  add(client, 1, "a", 2840);
  const hints = () => cachedKeywordOverlap(client, "a", market, terms);
  expect(hints().size).toBe(0);
  add(client, 1, "a", 2364, { size: 4 });
  expect(hints().size).toBe(0);
  add(client, 1, "a", 2364, { shared: 2, size: 15 });
  expect(hints().size).toBe(0);
});
