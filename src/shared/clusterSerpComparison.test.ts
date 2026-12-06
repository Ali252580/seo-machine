import { expect, it } from "vitest";
import { compareClusterSerps } from "./clusterSerpComparison";

const a = Array.from({ length: 10 }, (_, i) => ({
  rank: i + 1,
  url: "https://site.test/a/" + i,
}));
it.each([
  [0, "separate"],
  [1, "separate"],
  [2, "link"],
  [3, "link"],
  [4, "cluster"],
  [6, "cluster"],
  [7, "same-target"],
  [10, "same-target"],
])("interprets %s shared top-ten organic URLs as %s", (n, verdict) => {
  const b = a.map((r, i) => ({
    ...r,
    url: i < Number(n) ? r.url + "/?utm_source=x#title" : r.url + "?product=b",
  }));
  expect(compareClusterSerps(a, b).verdict).toBe(verdict);
});
it("withholds the verdict for a partial or duplicate sample and excludes deeper results", () => {
  const b = [
    ...a.slice(0, 8),
    { ...a[7], rank: 9 },
    { rank: 10, url: "not-a-url" },
    { ...a[9], rank: 11 },
  ];
  expect(compareClusterSerps(a, b)).toMatchObject({
    leftCount: 10,
    rightCount: 8,
    verdict: "incomplete",
  });
});
