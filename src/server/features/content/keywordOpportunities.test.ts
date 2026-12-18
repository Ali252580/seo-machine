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
it("prioritizes corroborated queries and preserves unmapped research in a large sample", () => {
  const term = "اجرای روف گاردن";
  const rows = prioritizeTopics(
    "own.ir",
    [{ keyword: "طراحی تراس" }],
    [
      { ...row("گاردن"), impressions: 285 },
      { ...row(term), impressions: 45 },
      ...Array.from({ length: 40 }, (_, i) => row("گل باغچه " + i)),
    ],
    [row(term)],
    [
      {
        keyword: term,
        device: "desktop",
        position: 6,
        url: "https://own.ir/guide",
      },
    ],
    [],
  );
  expect(rows).toHaveLength(30);
  expect(rows[0].keyword).toBe(term);
  expect(rows.some((r) => r.keyword === "طراحی تراس" && !r.page)).toBe(true);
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
