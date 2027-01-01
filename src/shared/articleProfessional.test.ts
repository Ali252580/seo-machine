import { it, expect } from "vitest";
import { garden } from "../../e2e/fixtures/articleExample";
import {
  inspectArticleDraft,
  visibleText,
  countWords,
  isSupportedArticleHtml,
} from "./articleDraft";
import {
  articleGoals,
  articleSize,
  completeOutline,
  faqReady,
  actionReady,
  sectionBudget,
} from "./articleStructure";
import { articleOptions, defaults, optionsError } from "./articleOptions";
import { draftHtml, toEditor } from "./liveWriting";
import {
  planSchema,
  suggestedOutline,
  titles,
  validHierarchy,
  type Intent,
} from "./editorial";
import { normalizeEditorHtml } from "@/client/features/content/articleEditorHtml";
import { makeSeo, faqOf, markdown, standalone } from "./articleSeo";
import { coverage, questionsFor, claimLedger } from "./articleEvidence";
import { withContents } from "./articlePresentation";
import { writingChecks } from "./writingChecks";
it("counts exactly 1500 visible Persian words in a complete comparison and its round trip", () => {
  const { draft, plan } = garden();
  const html = toEditor(draft, plan);
  const doc = inspectArticleDraft(html);
  expect(doc.wordCount).toBe(1500);
  expect(articleSize(draft)).toBe(1500);
  expect(doc.supportedHtml).toBe(true);
  expect(doc.distinctSections).toBe(7);
  expect(doc.repeatedParagraphs).toBe(0);
  expect(doc.outline.filter((h) => h.level === 3)).toHaveLength(3);
  expect(faqOf(html)).toHaveLength(3);
  expect(normalizeEditorHtml(html)).toBe(html);
  expect(html).not.toContain("<h1");
  expect(draftHtml(draft, plan).match(/<h1>/g)).toHaveLength(1);
  expect(withContents(html, "on")).toBe(html);
  const anchors = [...html.matchAll(/href="#(section-\d+)"/g)].map((x) => x[1]);
  expect(new Set(anchors).size).toBe(7);
  for (const a of anchors) expect(html.split('id="' + a + '"')).toHaveLength(2);
  expect(
    writingChecks(draft, {
      keyword: "روف گاردن",
      brief: plan.value,
      plan,
      sources: [],
    }).map((f) => f.rule),
  ).toEqual(["limited"]);
});
it("excludes metadata, hidden nodes and scripts, keeps compounds and table cells distinct", () => {
  const html =
    '<head><title>این عنوان مخفی است</title></head><p>می‌خواهم یاد بگیرم.</p><script type="application/ld+json">{"text":"نه این"}</script><span hidden>نه</span><span style="display: none !important">پنهان</span><p aria-hidden="true">مخفی</p><table><tr><th>پیشنهاد</th><td>اول</td></tr></table>';
  expect(countWords(visibleText(html))).toBe(5);
  expect(inspectArticleDraft(html).wordCount).toBe(5);
  expect(isSupportedArticleHtml(html)).toBe(false);
  expect(
    isSupportedArticleHtml('<h2 id="section-1" onclick="function()">تست</h2>'),
  ).toBe(false);
  expect(isSupportedArticleHtml('<a href="#fake">A</a>')).toBe(false);
});
it("honors full H2-H6 hierarchy, rejects skips and round-trips through the visual editor", () => {
  const { draft, plan } = garden();
  plan.outline = plan.outline
    .slice(0, 5)
    .map((r, i) => ({ ...r, level: ([2, 3, 4, 5, 6] as const)[i] }));
  draft.blocks = draft.blocks.slice(0, 6);
  expect(planSchema.safeParse(plan).success).toBe(true);
  const html = toEditor(draft, plan);
  expect(
    inspectArticleDraft(normalizeEditorHtml(html)).outline.map((h) => h.level),
  ).toEqual([2, 3, 4, 5, 6]);
  plan.outline[1].level = 4;
  expect(planSchema.safeParse(plan).success).toBe(false);
  expect(validHierarchy([{ level: 3 }])).toBe(false);
});
it("keeps seven distinct patterns and budgets each section without double-counting", () => {
  const intents: Intent[] = [
    "how_to",
    "troubleshoot",
    "compare",
    "buy",
    "service",
    "list",
    "pillar",
  ];
  const outlines = intents.map((k) =>
    suggestedOutline(k, "fa", "طراحی ساختمان"),
  );
  expect(new Set(outlines.map((r) => r[0].heading)).size).toBe(7);
  for (const [i, rows] of outlines.entries()) {
    const target = articleGoals("post", intents[i]).targetWords;
    const values = Object.values(
      sectionBudget(completeOutline(rows, "fa"), target),
    );
    expect(values.reduce((a, b) => a + b, 0)).toBe(target);
    expect(titles("طراحی ساختمان", "", intents[i], "fa")).toHaveLength(3);
  }
});
it("keeps locked sections unchanged on range change and respects all optional controls", () => {
  const { draft, plan } = garden();
  const original = structuredClone(draft);
  const options = articleOptions.parse({
    length: "short",
    table: "off",
    faq: "off",
    cta: "off",
    toc: "off",
    links: "off",
  });
  const rows = completeOutline(plan.outline, "fa", options);
  expect(rows.some((r) => ["faq", "table", "cta"].includes(r.format))).toBe(
    false,
  );
  expect(rows[0]).toEqual(plan.outline[0]);
  expect(
    writingChecks(draft, {
      keyword: "روف گاردن",
      brief: plan.value,
      sources: [],
      plan: { ...plan, settings: options },
    }).some((f) => f.rule === "word-count"),
  ).toBe(true);
  expect(draft).toEqual(original);
  for (const faq of ["on", "auto", "custom"] as const) {
    const s = { ...defaults, faq, faqCount: 3 };
    const lines = draft.blocks.at(-2)!.text.split("\n");
    expect(faqReady(lines, s)).toBe(true);
    lines[3] = lines[1];
    expect(faqReady(lines, s)).toBe(false);
  }
  expect(actionReady(draft.blocks.at(-1)!.text.split("\n"), ["L1"])).toBe(true);
  expect(
    optionsError({ ...defaults, cta: "custom", custom: "تماس ۰۹۱۲۱۲۳۴۵۶۷" }),
  ).toBeTruthy();
  expect(
    optionsError({
      ...defaults,
      cta: "custom",
      custom: "روی https://fake.test کلیک کنید",
    }),
  ).toBeTruthy();
  expect(
    optionsError({ ...defaults, length: "custom", min: 1900, max: 1500 }),
  ).toBeTruthy();
});
it("keeps optional schema tied to visible, unique answers; never fabricates URL, author or date", () => {
  const { draft, plan } = garden();
  const html = toEditor(draft, plan);
  const input = {
    html,
    title: draft.title,
    description: draft.meta,
    slug: "roof",
    keyword: "روف گاردن",
    domain: "garden.test",
    lang: "fa",
    related: ["پیشنهاد طراحی"],
    internal: plan.links,
    sources: [],
  };
  const schema = makeSeo(input);
  expect(schema.jsonLd["@graph"]).toHaveLength(1);
  expect(JSON.stringify(schema)).not.toMatch(/author|datePublished|FAQPage/);
  const exact = makeSeo({
    ...input,
    page: "https://garden.test/roof",
    schemaFaq: true,
  });
  expect(
    exact.jsonLd["@graph"].map((r) => ("@type" in r ? r["@type"] : undefined)),
  ).toEqual(["Article", "BreadcrumbList", "FAQPage"]);
  expect(standalone(input).match(/<h1>/g)).toHaveLength(1);
  expect(markdown(html, draft.title)).toContain("### اگر دو مجری");
  const withoutLink = toEditor(draft, { ...plan, links: [] });
  expect(withoutLink).not.toContain("https://garden.test");
  expect(withoutLink).not.toContain("مطالعهٔ راهنمای طراحی بام");
});
it("keeps stale and missing evidence distinct and records conflicts by section", () => {
  const { draft, plan } = garden();
  const q = questionsFor(plan.question, plan.outline, []);
  const sources = [
    {
      ...plan.links[0],
      note: "در پیشنهاد اجرای روف گاردن، دامنهٔ کار را جدا کنید.",
    },
  ];
  const now = Date.parse(sources[0].proof.at);
  expect(coverage(q, [], now).state).toBe("unavailable");
  expect(coverage(q, sources, now).state).toBe("partial");
  expect(coverage(q, sources, now + 32 * 86400000).state).toBe("stale");
  draft.blocks[0].claimIds = ["c1"];
  const entry = claimLedger(
    draft,
    sources,
    [
      {
        rule: "conflict",
        severity: "block",
        reason: "تعارض شواهد",
        block: "B1",
        quote: "برای مقایسه",
      },
    ],
    now,
  )[0];
  expect(entry.status).toBe("conflicting");
  expect(entry.evidence[0].id).toBe("c1");
});

it("keeps the repair example as a restricted draft even when structurally complete", async () => {
  const { repair } = await import("../../e2e/fixtures/repairExample");
  const { draft, plan } = repair();
  const output = toEditor(draft, plan);
  const doc = inspectArticleDraft(output);
  expect(doc.wordCount).toBeGreaterThanOrEqual(500);
  expect(doc.wordCount).toBeLessThanOrEqual(800);
  expect(faqOf(output)).toHaveLength(3);
  expect(output).toContain("<aside>");
  expect(output).not.toContain("<a ");
  expect(
    writingChecks(draft, {
      keyword: "آب دادن رادیاتور",
      plan,
      brief: plan.value,
      sources: [],
    }).map((f) => f.rule),
  ).toEqual(["expert", "limited"]);
});
