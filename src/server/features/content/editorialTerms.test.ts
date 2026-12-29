import { it, expect } from "vitest";
import {
  projectWritingNote,
  topicFocus,
  distinctTopics,
  editorialTerms,
  reviewStoredTopic,
} from "./editorialTerms";
import { overlappingTopicPages } from "./topicCoverage";
import { planArticle } from "@/shared/planArticle";
import type { SkillRun } from "@/shared/automaticSkills";
const domain = "chekadbam.com";
const query = "روف گاردن چیه؟";
const aliases = editorialTerms(domain, query);
const bad =
  "این مقاله باید توضیح بده روف‌گاردن چیست، چه تفاوتی با بام سبز و تراس سبز دارد و چه کاربردهایی دارد.";
it("finds the existing definition by slug or heading without confusing prices and galleries", () => {
  const pages = [
    "روف-گاردن-چیست",
    "بام-سبز",
    "هزینه-اجرای-روف-گاردن",
    "نمونه-روف-گاردن",
    "تراس-سبز",
  ].map((slug) => ({
    url: "https://" + domain + "/" + encodeURIComponent(slug) + "/",
    title: "",
  }));
  for (const q of [
    query,
    "روف‌گاردن یعنی چی",
    "معنی روف گاردن",
    "بام سبز چیست؟",
  ]) {
    expect(overlappingTopicPages(q, pages, aliases)).toEqual(pages.slice(0, 2));
  }
  expect(overlappingTopicPages(query, pages)).toEqual([pages[0]]);
  expect(
    distinctTopics(
      [
        query,
        "بام سبز چیست",
        "روف گاردن یعنی چی",
        "هزینه روف گاردن",
        "قیمت بام سبز",
        "زهکشی روف گاردن",
      ].map((keyword) => ({ keyword })),
      domain,
    ).map((t) => t.keyword),
  ).toEqual([query, "هزینه روف گاردن", "زهکشی روف گاردن"]);
});
it("uses owner terminology for the right site and leaves genuine comparisons available", () => {
  expect(aliases).toEqual(["روف گاردن", "بام سبز"]);
  expect(editorialTerms("https://www.chekadbam.com/", "بام سبز")).toEqual(
    aliases,
  );
  expect(editorialTerms(domain + ".example.com", query)).toEqual([]);
  expect(editorialTerms(domain, "آبیاری باغچه")).toEqual([]);
  expect(topicFocus(domain, query).rejects(bad)).toBe(true);
  expect(topicFocus(domain, query).rejects("فرق روف گاردن با تراس سبز")).toBe(
    true,
  );
  expect(topicFocus(domain, query).rejects("روف گاردن یا بام سبز")).toBe(true);
  expect(
    topicFocus(domain, query).rejects(
      "یک بام قابل استفاده را با مثال و نقش هر جزء توضیح بده",
    ),
  ).toBe(false);
  const explicit = "تفاوت روف گاردن با تراس سبز";
  expect(topicFocus(domain, explicit).rejects(explicit)).toBe(false);
  const fake = "تفاوت روف گاردن با بام سبز";
  expect(topicFocus(domain, fake).rejects(fake)).toBe(true);
  expect(topicFocus("other.org", fake).rejects(fake)).toBe(false);
});
it("does not repeat an old unsuitable proposal from the scheduled report", () => {
  const run: SkillRun = {
    status: "reviewed",
    updatedAt: new Date().toISOString(),
    tools: [],
    name: "keyword-research",
    report: bad,
    topicMarket: { domain, locationCode: 2364, languageCode: "fa" },
    writingTopic: {
      status: "ready",
      seed: query,
      demand: { source: "google_suggest" },
      results: [],
      sources: { discovery: true, wordpress: false, searchConsole: false },
      keyword: query,
      title: query,
      angle: bad,
    },
  };
  const safe = reviewStoredTopic(run);
  expect(safe.writingTopic?.status).toBe("off_topic");
  expect(safe.report).not.toContain("تراس");
  expect(run.report).toBe(bad);
});
it("keeps distractors out of the outline even when repeated on several sites", () => {
  const search = [
    { keys: ["تفاوت روف گاردن و تراس سبز"], clicks: 450, impressions: 2000 },
    { keys: ["اجزای روف گاردن"], clicks: 2, impressions: 25 },
  ];
  const sources = ["a.org", "b.org"].map((host) => ({
    url: "https://" + host,
    structure: {
      headings: ["تفاوت روف گاردن و تراس سبز", "اجزای روف گاردن"],
      formats: [],
    },
  }));
  const plan = planArticle("روف گاردن چیست", "guide", sources, search, aliases);
  expect(plan.interest).toBe("اجزای روف گاردن");
  expect(plan.topics).not.toContain("تراس");
  expect(plan.summary.join(" ")).not.toContain("تراس");
});
it("keeps the confirmed drip system local to the relevant Chekadbam topics", () => {
  expect(projectWritingNote(domain, query)).toContain(
    "آبیاری قطره‌ای اتوماتیک",
  );
  expect(projectWritingNote("other.ir", query)).toBe("");
  expect(projectWritingNote(domain, "نورپردازی ویلا")).toBe("");
});
