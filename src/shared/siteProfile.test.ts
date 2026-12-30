import { it, expect } from "vitest";
import { selectSources, groundProfile, reliableSections } from "./siteProfile";
import {
  factChanges,
  linkChanges,
  applyRevision,
  mapTargets,
} from "./siteRevisions";
const domain = "example.ir",
  home = "https://example.ir/",
  url = home + "about";
const old = "بازدید اولیه رایگان است",
  next = "بازدید اولیه فقط در تهران رایگان است";
const row = {
  key: "business_overview" as const,
  content: old,
  updatedAt: "1",
  updatedBy: "user" as const,
};
const quote = { id: 0, quote: next };
const profile = groundProfile(
  domain,
  [{ url, title: "درباره ما", text: next }],
  [row],
  {
    pages: [
      {
        ...quote,
        primary: "خدمات",
        secondary: ["نمونه کار"],
        uncertain: false,
      },
    ],
    fields: [
      {
        key: row.key,
        summary: next,
        conflict: true,
        question: "در کدام شهر؟",
        choices: [next],
        sources: [quote],
      },
      {
        key: "current_goal",
        summary: "ادعای نادرست",
        conflict: false,
        question: "",
        choices: [],
        sources: [{ id: 0, quote: "ادعای نادرست" }],
      },
    ],
  },
);
it("deduplicates equivalent URLs and ignores external and filtered pages", () => {
  expect(
    selectSources(domain, [
      home + "%D8%AA/",
      home + "ت",
      url,
      home + "?a=1",
      "https://other.ir/a",
    ]),
  ).toEqual([home, url, home + "%D8%AA/"]);
});
it("keeps both purposes, rejects fabricated sources and waits for explicit conflict resolution", () => {
  expect(profile.pages[0].secondary).toEqual(["نمونه کار"]);
  expect(reliableSections([row], profile)).toEqual([]);
  expect(
    reliableSections([{ ...row, updatedAt: "2", content: next }], profile).map(
      (s) => s.content,
    ),
  ).toEqual([next]);
});
it("does not reuse unsupported claims from uncertain pages", () => {
  const p = groundProfile(
    domain,
    [{ url, title: "درباره ما", text: next }],
    [],
    {
      pages: [{ ...quote, primary: "نامشخص", secondary: [], uncertain: true }],
      fields: [
        {
          key: row.key,
          summary: next,
          conflict: false,
          question: "",
          choices: [],
          sources: [quote],
        },
      ],
    },
  );
  expect(reliableSections([], p)).toEqual([]);
});
it("retains a qualified answer without requiring other fields", () => {
  expect(
    reliableSections([{ ...row, updatedAt: "2", content: next }], profile),
  ).toHaveLength(1);
});
it("patches an exact statement, preserving neighboring content and refusing stale versions", () => {
  const html = "<p>" + old + '.</p><p>آبیاری قطره‌ای</p><img src="a">';
  const edits = factChanges(html, old, next);
  expect(edits).toHaveLength(1);
  expect(applyRevision(html, html, edits[0])).toBe(html.replace(old, next));
  expect(() => applyRevision(html + "!", html, edits[0])).toThrow();
  expect(factChanges("<p>امروز " + old + "</p>", old, next)).toEqual([]);
});
it("links a cluster only on existing phrases, in both directions", () => {
  const group = {
    pillar: { title: "روف گاردن", url: home + "roof" },
    pages: [{ title: "طراحی روف گاردن", url: home + "design" }],
  };
  for (const [a, b] of [
    [group.pillar, group.pages[0]],
    [group.pages[0], group.pillar],
  ]) {
    const targets = mapTargets([group], a.url, "");
    const html = "<p>" + b.title + " در تهران</p>";
    const edits = linkChanges(html, targets, domain, a.url);
    expect(edits).toHaveLength(1);
    const linked = applyRevision(html, html, edits[0]);
    expect(linked.replace(/<\/?a[^>]*>/g, "")).toEqual(html);
    expect(linkChanges(linked, targets, domain, a.url)).toEqual([]);
    expect(linkChanges("<p>موضوع دیگر</p>", targets, domain, a.url)).toEqual(
      [],
    );
  }
});
