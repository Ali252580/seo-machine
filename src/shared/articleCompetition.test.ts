import { expect, it } from "vitest";
import {
  comparisonKey,
  exactQueryMetrics,
  positionChanges,
  suggestedPrimary,
} from "./articleCompetition";

const url = "https://example.com/a";
const row = (keys: string[], clicks = 1, impressions = 10, position = 8) => ({
  keys,
  clicks,
  impressions,
  position,
});
it("compares only impressions for the exact query and project host, and explains a unique click leader", () => {
  const metrics = exactQueryMetrics(
    [
      row(["keyword", url], 8),
      row(["keyword", url + "?p=1"], 0),
      row(["keyword", url + "/zero"], 0, 0),
      row(["another keyword", url + "b"]),
      row(["keyword", "https://example.com.other.test/a"]),
    ],
    "example.com",
    "keyword",
  );
  expect(metrics.map((m) => m.url)).toEqual([url, url + "?p=1"]);
  expect(suggestedPrimary(metrics)).toBe(url);
  expect(suggestedPrimary([metrics[0]])).toBeNull();
  const fragments = exactQueryMetrics(
    [row(["keyword", url], 2, 20, 6), row(["keyword", url + "#q"], 1, 10, 9)],
    "example.com",
    "keyword",
  );
  expect(fragments).toEqual([{ url, clicks: 3, impressions: 30, position: 7 }]);
  expect(suggestedPrimary(fragments)).toBeNull();
  expect(
    suggestedPrimary([metrics[0], { ...metrics[1], clicks: 8 }]),
  ).toBeNull();
});
it("compares only full observed pairs using impressions as weights and excludes out-of-window dates", () => {
  const changes = positionChanges(
    [
      row(["2026-10-01", url], 0, 90, 10),
      row(["2026-10-14", url], 0, 10, 20),
      row(["2026-10-15", url], 0, 20, 8),
      row(["2026-10-28", url + "b"]),
      row(["2026-09-30", url], 0, 100, 100),
    ],
    "2026-10-28",
  );
  expect(changes.get(url)).toBe(3);
  expect(changes.has(url + "b")).toBe(false);
});
it("invalidates editorial clearance for newly found pages, drafts, or another topic but not ordering", () => {
  const key = comparisonKey("q", [url, url + "b"], []);
  expect(comparisonKey("q", [url + "b", url + "#part"], [])).toBe(key);
  expect(comparisonKey("q", [url, url + "b"], ["draft"])).not.toBe(key);
  expect(comparisonKey("q", [url], [])).not.toBe(key);
  expect(comparisonKey("new", [url, url + "b"], [])).not.toBe(key);
});
