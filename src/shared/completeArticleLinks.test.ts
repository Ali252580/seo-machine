import { expect, it } from "vitest";
import { inspectArticleDraft } from "./articleDraft";
import { completeArticleLinks } from "./completeArticleLinks";

const domain = "example.com";
const targets = [
  "طراحی باغ",
  "آب یاری باغ",
  "خاک مناسب",
  "کاشت درخت",
  "گل کاری",
  "هرس درخت",
  "تجهیزات باغ",
].map((title, i) => ({ url: "https://example.com/" + i, title }));

it("does not automatically assign a shared search phrase to competing destinations", () => {
  const html = "<p>طراحی فضای سبز</p>";
  const links = [
    {
      url: "https://example.com/garden",
      title: "گیاهان باغ",
      anchors: ["طراحی فضای سبز"],
    },
    {
      url: "https://example.com/roof",
      title: "باغ بام",
      anchors: ["طراحی فضای سبز"],
    },
  ];
  expect(completeArticleLinks(html, links, domain)).toBe(html);
});
it("recognizes tracked variants of the source and rejects CMS templates", () => {
  const html = "<p>طراحی باغ</p>";
  for (const url of [
    "https://www.example.com/self/?utm_source=sidebar",
    "https://example.com/element_category/header/",
  ]) {
    expect(
      completeArticleLinks(html, [{ url, title: "طراحی باغ" }], domain, [
        "https://example.com/self",
      ]),
    ).toBe(html);
  }
});
it("supplements one existing link without changing the text or headings", () => {
  const html =
    '<h2>خاک مناسب</h2><p><a href="https://example.com/0/">طراحی باغ</a></p>' +
    targets
      .slice(1)
      .map(
        (t) =>
          "<p>" +
          "باغ ".repeat(225) +
          t.title.replace("آب یاری", "آب‌یاری") +
          "</p>",
      )
      .join("");
  const out = completeArticleLinks(html, targets, domain);
  expect(inspectArticleDraft(out).links).toHaveLength(6);
  expect(out).toContain(">آب‌یاری باغ</a>");
  expect(out).toContain("<h2>خاک مناسب</h2>");
  expect(inspectArticleDraft(out).text).toBe(inspectArticleDraft(html).text);
  expect(completeArticleLinks(out, targets, domain)).toBe(out);
});
it("avoids self, merge, external links, duplicate phrases and unrelated text", () => {
  const html =
    "<p>" +
    "باغ ".repeat(900) +
    "طراحی باغ</p><p>خاک مناسب</p><p>کاشت درخت</p><p>گل کاری</p><p>گل کاری</p>";
  const result = completeArticleLinks(
    html,
    [
      targets[0],
      targets[2],
      { ...targets[3], url: "https://other.com/a" },
      targets[4],
      { ...targets[4], url: "https://example.com/other" },
      targets[6],
    ],
    domain,
    [targets[0].url, targets[2].url],
  );
  // Two distinct pages claim «گل کاری». Neither is a safe default.
  expect(inspectArticleDraft(result).links).toEqual([]);
});
it("uses a verified query on short drafts and leaves unmatched drafts alone", () => {
  const t = { ...targets[0], anchors: ["آبیاری قطره ای"] };
  expect(
    completeArticleLinks(
      "<p>آبیاری قطره‌ای</p><p>خاک مناسب</p>",
      [t, targets[2]],
      domain,
    ),
  ).toBe(
    '<p><a href="https://example.com/0">آبیاری قطره‌ای</a></p><p>خاک مناسب</p>',
  );
  expect(completeArticleLinks("<p>باغ</p>", targets, domain)).toBe(
    "<p>باغ</p>",
  );
});
