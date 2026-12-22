import { describe, expect, it, vi } from "vitest";
import {
  discoverCompetitorArticles,
  mergeResearchResults,
} from "./researchDiscovery";
import { parseResearchAnswer } from "./researchAnswer";
import { collectArticleReferences } from "./articleReferences";
import {
  researchDestinations,
  distinctReferences,
  researchDigest,
  writingSources,
} from "@/shared/researchDigest";
import { planArticle } from "@/shared/planArticle";
const fa =
  "زهکشی در روف گاردن راه خروج آب اضافی را فراهم می‌کند و بازدید از خروجی آب برای نگهداری بام ضروری است.";
const en =
  "A green roof uses a drainage layer to carry excess water away from the growing medium above it.";
const keyword = "روف گاردن";
const refs = [
  {
    title: keyword,
    url: "https://first.ir/page",
    excerpt: fa,
    sections: [{ heading: "لایه زهکش", text: fa }],
  },
  {
    title: "Green roofs",
    url: "https://college.edu/green",
    excerpt: en,
    sections: [{ heading: "Drainage", text: en }],
  },
];
describe("project research", () => {
  it("prefers an exact guide and skips tag archives, unrelated or external pages", async () => {
    const discover = vi.fn(async () => ({
      blocked: false,
      urls: [
        "https://rival.ir/category/روف-گاردن",
        "https://rival.ir/بام-سبز-خاص",
        "https://rival.ir/روف-گاردن-چیست",
        "https://foreign.ir/روف-گاردن",
        "https://rival.ir/تراس-سبز",
      ],
    }));
    const rows = await discoverCompetitorArticles(
      "chekadbam.com",
      keyword,
      ["rival.ir", "chekadbam.com", "rival.ir"],
      discover,
    );
    expect(rows.map((r) => r.title)).toEqual(["روف گاردن چیست", "بام سبز خاص"]);
    expect(discover).toHaveBeenCalledTimes(1);
    expect(
      (
        await discoverCompetitorArticles(
          "other.ir",
          keyword,
          ["rival.ir"],
          discover,
        )
      ).map((r) => r.title),
    ).toEqual(["روف گاردن چیست"]);
  });
  it("does not turn a citation into a ranking, keeps a measured rank and strips tracking duplicates", () => {
    const citation = {
      title: "example",
      url: "https://rival.ir/page/?utm_source=ad#top",
      referringDomains: null,
    };
    expect(mergeResearchResults([citation])[0].rank).toBeUndefined();
    expect(
      mergeResearchResults([
        citation,
        { ...citation, url: "https://rival.ir/page", rank: 7 },
      ]),
    ).toMatchObject([{ rank: 7 }]);
  });
  it("retries a different article on a failed domain and discards related-post widgets", async () => {
    const results = ["missing", "answer"].map((s) => ({
      url: "https://rival.ir/" + s,
      title: keyword,
      referringDomains: null,
    }));
    const out = await collectArticleReferences(
      "own.ir",
      { keyword, deep: true, selected: [], results },
      async (url) =>
        url.endsWith("missing")
          ? null
          : "<main><h2>زهکشی</h2><p>" +
            fa +
            '</p><div class="ad-related"><h2>گلدان</h2><p>' +
            fa +
            "</p></div></main>",
    );
    expect(out.attempted).toBe(2);
    expect(out.references[0].sections).toEqual([
      { heading: "زهکشی", text: fa },
    ]);
  });
  it("grounds the plan and links in passages across languages while excluding thin pages and other projects", () => {
    const topics = researchDigest(
      keyword,
      refs,
      ["روف گاردن", "بام سبز"],
      "green roof",
    );
    const supported = topics.find((t) => t.term === "زهکشی")!;
    expect(supported.evidence.map((p) => p.source)).toEqual([1, 2]);
    expect(writingSources(refs, topics)[1].excerpt).toContain(en);
    const page = {
      title: "زهکشی روف گاردن",
      bodyKind: "text",
      bodyWords: 150,
      url: "https://own.ir/article",
      pageType: "article" as const,
    };
    const options = [
      { ...page, url: "https://other.ir/a" },
      { ...page, bodyKind: "visual" },
      { ...page, pageType: "product" as const },
      { ...page, pageType: "portfolio" as const },
      { ...page, bodyWords: 8 },
    ];
    expect(
      researchDestinations("own.ir", keyword, options, [supported])[0].page,
    ).toBeUndefined();
    expect(
      researchDestinations(
        "own.ir",
        keyword,
        [...options, page],
        [supported],
      )[0].page,
    ).toEqual(page);
    expect(
      planArticle(keyword, "guide", refs, [], {
        synonyms: [],
        sharedSections: topics.map((t) => t.term),
      }).summary.join(" "),
    ).toContain("زهکشی");
  });
  it("never counts copies, subdomains or unwanted comparisons as independent topic support", () => {
    const copies = [
      refs[0],
      { ...refs[0], url: "https://copy.org/1" },
      { ...refs[1], url: "https://blog.first.ir/b" },
    ];
    expect(distinctReferences(copies)).toHaveLength(1);
    expect(researchDigest(keyword, copies)).toEqual([]);
    expect(
      researchDigest(keyword, [
        refs[0],
        {
          ...refs[1],
          sections: [{ heading: "تفاوت روف گاردن و تراس", text: en }],
        },
      ]),
    ).toEqual([]);
  });
  it("rejects invented or mismatched quotations, URLs, numbers and single-domain answers", () => {
    const findings = [
      { source: 1, quote: fa, answer: "خروجی آب را بررسی کنید." },
      { source: 2, quote: en, answer: "نقش زهکشی خروج آب اضافی است." },
    ];
    const parse = (data: unknown) =>
      parseResearchAnswer(JSON.stringify(data), [fa, en], keyword, []);
    expect(parse(findings)).toEqual(findings);
    for (const patch of [
      { quote: fa },
      { source: 3 },
      { answer: "اطلاعات در https://example.org" },
      { answer: "هزینه حدود ۳۰۰ ریال است." },
      { answer: "تفاوت روف گاردن و تراس سبز" },
    ])
      expect(parse([findings[0], { ...findings[1], ...patch }])).toEqual([]);
    expect(parseResearchAnswer("not JSON", [fa, en], keyword, [])).toEqual([]);
  });
});
