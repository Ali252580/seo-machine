import { it, expect } from "vitest";
import { prioritizeTopics } from "./keywordOpportunities";
const row = (word: string, host = "own.ir") => ({
  keys: [word, "https://" + host + "/guide"],
  clicks: 2,
  impressions: 90,
  position: 9,
  ctr: 2 / 90,
});
it("routes new queries and tracked weak pages to the right site, ignoring foreign data", () => {
  const rows = prioritizeTopics(
    "own.ir",
    [{ keyword: "طراحی تراس" }],
    [row("بام سبز"), row("سایت دیگر", "foreign.ir")],
    [row("گلکاری")],
    [
      {
        keyword: "نگهداری گیاه",
        device: "mobile",
        position: 13,
        url: "https://own.ir/plants",
      },
    ],
    [],
  );
  expect(rows.map((r) => r.keyword)).toEqual([
    "بام سبز",
    "نگهداری گیاه",
    "طراحی تراس",
  ]);
  expect(rows[0].reason).toContain("تازه");
  expect(rows[0].page).toBe("https://own.ir/guide");
  expect(rows[1].page).toBe("https://own.ir/plants");
  expect(rows[2].page).toBeNull();
});
it("requires a comparison baseline and reuses a discovered page", () => {
  const rows = prioritizeTopics(
    "own.ir",
    [{ keyword: "طراحی تراس" }],
    [row("بام سبز")],
    null,
    [],
    [{ title: "طراحی تراس", url: "https://own.ir/design" }],
  );
  expect(rows[0].reason).not.toContain("تازه");
  expect(rows[1].page).toBe("https://own.ir/design");
});
