import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { it, expect, vi } from "vitest";
import { IranKeywordFilters } from "./IranKeywordFilters";
import type { KeywordResearchRow } from "@/types/keywords";
it("shows source coverage, a Persian date range and keyword groups without claiming national demand", () => {
  const sample = { start: "2026-01-01", end: "2026-01-28" };
  const row: KeywordResearchRow = {
    keyword: "قیمت روف گاردن چقدر است؟",
    iranResearch: true,
    fromGoogleSuggest: true,
    siteStats: { ...sample, impressions: 32, clicks: 4, position: 7 },
    searchVolume: null,
    trend: [],
    keywordDifficulty: null,
    cpc: null,
    competition: null,
    intent: "commercial",
  };
  const html = renderToStaticMarkup(
    createElement(IranKeywordFilters, {
      controller: {
        hiddenVariants: 0,
        includeVariants: false,
        setIncludeVariants: vi.fn(),
        rows: [row],
        matches: [row],
        group: "all",
        topic: "-هتل",
        topics: [["هتل", 3]],
        setGroup: vi.fn(),
        setTopic: vi.fn(),
        sample,
      },
    }),
  );
  for (const label of [
    "پیشنهادهای گوگل",
    "چندمنبعی",
    "خرید و قیمت",
    "پرسش‌ها",
    "میانگین رتبهٔ ۴ تا ۲۰",
    "۱۴۰۴",
    "حذف این موضوع",
    "برآورد معتبر حجم ماهانهٔ ایران دریافت نشد",
  ])
    expect(html).toContain(label);
  expect(html).not.toContain("2026");
});
