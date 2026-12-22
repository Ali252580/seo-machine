import { expect, it } from "vitest";
import { articleFormula } from "@/shared/articleFormula";
import { articleChecklist } from "@/shared/articleChecklist";
import { keywordEvidence } from "./articleKeywordAudit";

it("keeps query metrics separate by page and never uses a page total or a suggestion as a rank", () => {
  const hit = {
    keys: ["روف گاردن چیست", "https://site.test/a"],
    impressions: 60,
    clicks: 8,
    position: 4,
  };
  const second = {
    ...hit,
    keys: ["روف گاردن چیست", "https://site.test/b"],
    position: 10,
    impressions: 15,
  };
  const audit = keywordEvidence({
    keyword: "روف گاردن چیست؟",
    rows: [
      { ...hit, keys: ["https://site.test/a"] },
      { ...hit, keys: ["گاردن پارتی", "https://site.test/a"] },
      second,
      hit,
    ],
    ideas: [{ phrase: "قیمت روف گاردن" }],
  });
  expect(audit.rows).toEqual([hit, second]);
  expect(audit.ideas).toHaveLength(1);
  expect(audit.mentions("روف‌گاردن یا بام سبز")).toBe(true);
});
it("does not give an invented subtopic credit for matching only the seed", () => {
  const audit = keywordEvidence({
    keyword: "روف گاردن چیه",
    aliases: ["روف گاردن", "بام سبز"],
    currentPageText:
      "در بام سبز آبیاری قطره‌ای اتوماتیک برای گیاهان در نظر گرفته شده است.",
  });
  expect(
    audit.matchHeading("روی یک بام کوچک چطور برای نشستن جا باز کنیم؟")?.best,
  ).toBeUndefined();
  expect(
    audit.matchHeading("آبیاری قطره‌ای اتوماتیک روف گاردن چگونه کار می‌کند؟")
      ?.best,
  ).toMatchObject({
    label: "صفحهٔ فعلی",
    words: ["آبیاری", "قطره", "اتوماتیک"],
  });
  expect(audit.mentions("بام سبز")).toBe(true);
  expect(keywordEvidence({ keyword: "روف گاردن" }).mentions("بام سبز")).toBe(
    false,
  );
  expect(keywordEvidence({ keyword: "روف گاردن" }).hasEvidence).toBe(false);
});
it("keeps the writer and the visible formula in sync", () => {
  for (const [, step] of articleFormula)
    expect(articleChecklist).toContain(step);
});
