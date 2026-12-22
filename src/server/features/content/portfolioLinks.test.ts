import { expect, it } from "vitest";
import { portfolioFor } from "@/shared/portfolioLinks";
import { inspectPageType } from "./inspectPageType";
import { selectArticleLinks } from "./articleLinkCandidates";

const domain = "example.ir";
const topic = "روف گاردن چیست؟";
const gallery = {
  url: "https://example.ir/category/نمونه-پروژه-روف-گاردن/",
  title: "نمونه کارهای روف گاردن » چکادبام طراح و مجری روف گاردن",
};
const other = {
  url: "https://example.ir/category/نمونه-پروژه-تراس-سبز/",
  title: "نمونه کارهای تراس سبز » چکادبام طراح و مجری روف گاردن",
};
it("recognizes the Persian showcase archive without treating a blog or a single project as an archive", () => {
  expect(
    inspectPageType(
      '<body class="category"><h1>نمونه‌کارهای روف گاردن</h1></body>',
      gallery.url,
    ),
  ).toBe("portfolioCategory");
  expect(
    inspectPageType(
      '<body class="category"><h1>آموزش</h1></body>',
      "https://example.ir/category/guides",
    ),
  ).toBe("articleCategory");
  expect(
    inspectPageType(
      '<body class="single-post"><h1>نمونه‌کارهای روف گاردن</h1></body>',
      "https://example.ir/blog/guide",
    ),
  ).toBe("article");
});
it("matches the topic, never site branding, external domains or the target itself", () => {
  expect(
    portfolioFor(domain, topic, [
      other,
      { ...gallery, url: gallery.url.replace(domain, "other.ir") },
    ]),
  ).toBeUndefined();
  expect(
    portfolioFor(domain, topic, [gallery], encodeURI(gallery.url)),
  ).toBeUndefined();
  expect(portfolioFor(domain, topic, [other, gallery])).toEqual(gallery);
});
it("reserves a verified-link candidate slot for the relevant archive even on large sites", () => {
  const mapped = Array.from({ length: 14 }, (_, i) => ({
    title: "روف گاردن " + i,
    url: "https://example.ir/article/" + i,
  }));
  const result = selectArticleLinks({
    domain,
    topic: topic + " " + topic,
    keyword: topic,
    mapped,
    pages: [
      ...mapped,
      other,
      gallery,
      { ...gallery, url: encodeURI(gallery.url) },
    ],
  });
  expect(result).toHaveLength(10);
  expect(result[0].url).toBe(mapped[0].url);
  expect(result[1]).toMatchObject({
    url: gallery.url,
    pageType: "portfolioCategory",
  });
  expect(result.filter((r) => r.pageType === "portfolioCategory")).toHaveLength(
    1,
  );
});
