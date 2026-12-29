import { createElement, isValidElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { it, expect, vi } from "vitest";
import { GoogleRelatedSearches, KeywordSource } from "./GoogleRelatedSearches";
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
  const table = withRelatedRows(
    [row(seed), row(terms[0])],
    [...phrases, terms[0]],
    150,
  );
  expect(
    table.filter((r) => inIranGroup(r, "related")).map((r) => r.keyword),
  ).toEqual(terms);
  expect(
    table.filter((r) => inIranGroup(r, "suggest")).map((r) => r.keyword),
  ).toEqual([seed, terms[0]]);
});
it("does not render a duplicate preview while waiting or after related results arrive", () => {
  for (const relatedSearches of [undefined, terms]) {
    const html = renderToStaticMarkup(
      createElement(GoogleRelatedSearches, {
        controller: {
          relatedSearches,
          seedSnapshot: {
            isFetching: !relatedSearches,
            isError: false,
            isPending: !relatedSearches,
            error: null,
            refetch: vi.fn(),
          },
          rows: [row(terms[1])],
        },
      }),
    );
    expect(html).toBe("");
  }
});
it("reuses the source label for prefilling without bubbling to a paid row action", () => {
  const setFieldValue = vi.fn(),
    stopPropagation = vi.fn();
  const link = KeywordSource({
    row: row("طراحی تراس سبز"),
    controls: { setFieldValue },
  });
  vi.stubGlobal("document", { getElementById: () => null });
  try {
    if (
      !isValidElement<{
        onClick: (e: { stopPropagation: () => void }) => void;
      }>(link) ||
      link.type !== "button"
    )
      throw Error("Expected source button");
    link.props.onClick({ stopPropagation });
  } finally {
    vi.unstubAllGlobals();
  }
  expect(stopPropagation).toHaveBeenCalledOnce();
  expect(setFieldValue).toHaveBeenCalledWith("keyword", "طراحی تراس سبز");
});
it("keeps non-Iran markets and their metrics separate from Iran research", () => {
  const rows = withRelatedRows(
    [{ ...row("seed"), iranResearch: false }],
    ["more", "more"],
    100,
    false,
  );
  expect(rows).toHaveLength(2);
  expect(rows[1]).toMatchObject({
    iranResearch: false,
    fromGoogleRelated: true,
    intent: "unknown",
    searchVolume: null,
  });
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
