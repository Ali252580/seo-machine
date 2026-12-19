import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { it, expect, vi } from "vitest";
import {
  GoogleRelatedSearches,
  RelatedSearchList,
} from "./GoogleRelatedSearches";
import { relatedQueries } from "@/server/features/keywords/services/research/related-queries";
import { focusedIdeas, withRelatedRows } from "@/shared/keywordRelevance";
import { ideaSources, inIranGroup } from "@/shared/iranKeywordResearch";
const seed = "روف گاردن";
const terms = [
  "نمونه روف گاردن در ایران",
  "روف گاردن چیست",
  "معنی روف گاردن در ساختمان",
  "زیباترین روف گاردن تهران",
  "تصاویر روف گاردن",
  "معایب روف گاردن",
  "روف گاردن پشت بام",
  "عکس روف گاردن لاکچری",
];
const row = (keyword: string) => ({
  keyword,
  searchVolume: null,
  trend: [],
  keywordDifficulty: null,
  cpc: null,
  competition: null,
  intent: "unknown" as const,
  iranResearch: true,
  fromGoogleSuggest: true,
});
it("renders all eight screenshot terms from a simulated Google block, preserving order and distinct modifiers", () => {
  const phrases = relatedQueries(seed, [
    ...terms.map((query) => ({ query })),
    { query: "روف‌گاردن چیست؟" },
    { query: seed },
    null,
    { query: 45 },
    { query: "https://bad.test" },
  ]);
  expect(phrases).toEqual(terms);
  const html = renderToStaticMarkup(
    createElement(RelatedSearchList, { phrases, seed, onPick: vi.fn() }),
  );
  expect(html.match(/<button/g)).toHaveLength(8);
  for (const term of terms) expect(html).toContain(term);
});
it("shows real completions while the SERP is pending, then switches to related results", () => {
  const render = (relatedSearches?: string[]) =>
    renderToStaticMarkup(
      createElement(GoogleRelatedSearches, {
        controller: {
          searchedKeyword: seed,
          controlsForm: { setFieldValue: vi.fn() },
          seedSnapshot: {
            isFetching: !relatedSearches,
            isPending: !relatedSearches,
          },
          rows: [row(terms[0])],
          relatedSearches,
        } as unknown as Parameters<
          typeof GoogleRelatedSearches
        >[0]["controller"],
      }),
    );
  const pending = render();
  expect(pending).toContain("پیشنهادهای تکمیل خودکار گوگل");
  expect(pending).toContain(terms[0]);
  const ready = render([terms[1]]);
  expect(ready).toContain("جست‌وجوهای مرتبط گوگل");
  expect(ready).toContain(terms[1]);
  expect(ready).not.toContain(terms[0]);
});
it("keeps measured rows and attaches provenance only on exact matches", () => {
  const rows = withRelatedRows(
    [
      row(seed),
      { ...row(terms[1]), searchVolume: 90 },
      row("روف گاردن چیه"),
      row("روف گاردن هتل"),
      row("روف گاردن یعنی چی"),
    ],
    terms,
    150,
  );
  const filtered = focusedIdeas(rows, seed);
  expect(filtered).toHaveLength(9);
  const related = filtered.filter((r) => inIranGroup(r, "related"));
  expect(related).toHaveLength(8);
  const measured = related.find((r) => r.keyword === terms[1])!;
  expect(ideaSources(measured)).toContain("جست‌وجوی مرتبط گوگل");
  expect(measured.searchVolume).toBe(90);
  expect(related.filter((r) => r.searchVolume === null)).toHaveLength(7);
  expect(rows).toHaveLength(12);
});
it("allows place searches and retains site evidence even for less common meanings", () => {
  const hotel = row("روف گاردن هتل عباسی");
  expect(focusedIdeas([hotel], "هتل")).toHaveLength(1);
  expect(
    focusedIdeas(
      [
        {
          ...hotel,
          siteStats: {
            start: "a",
            end: "b",
            impressions: 4,
            clicks: 0,
            position: 5,
          },
        },
      ],
      seed,
    ),
  ).toHaveLength(1);
  expect(
    focusedIdeas(
      [row("قیمت لوله‌کشی"), row("هزینه لوله کشی"), row("هزینه لوله کشی گاز")],
      "لوله کشی",
    ),
  ).toHaveLength(2);
});
