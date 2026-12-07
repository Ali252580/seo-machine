import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { inspectArticleDraft } from "@/shared/articleDraft";
import { ArticlePreview } from "./ArticlePreview";

it("does not present the previous draft as the result while generating", () => {
  const html = renderToStaticMarkup(
    createElement(ArticlePreview, {
      content: "<p>previous draft</p>",
      keyword: "",
      title: "",
      structure: inspectArticleDraft("<p>previous draft</p>"),
      generating: true,
    }),
  );
  expect(html).toContain("نگارش مقالهٔ جدید در حال انجام است");
  expect(html).not.toContain("<iframe");
  expect(html).not.toContain("previous draft");
});

it("labels preserved content after failed generation", () => {
  const html = renderToStaticMarkup(
    createElement(ArticlePreview, {
      content: "<p>previous draft</p>",
      keyword: "",
      title: "",
      structure: inspectArticleDraft("<p>previous draft</p>"),
      generationFailed: true,
    }),
  );
  expect(html).toContain("متن زیر پیش‌نویس قبلی است");
  expect(html).toContain("previous draft");
});

it("explains an empty draft instead of showing a blank document", () => {
  const html = renderToStaticMarkup(
    createElement(ArticlePreview, {
      content: "",
      keyword: "",
      title: "",
      structure: inspectArticleDraft(""),
    }),
  );
  expect(html).toContain("پس از نگارش یا واردکردن متن");
  expect(html).not.toContain("<iframe");
});

it("keeps generated markup sandboxed and wraps long text on small screens", () => {
  const html = renderToStaticMarkup(
    createElement(ArticlePreview, {
      content: "<h2>عنوان</h2><p>متن</p>",
      keyword: "",
      title: "",
      structure: inspectArticleDraft("<h2>عنوان</h2><p>متن</p>"),
    }),
  );
  expect(html).toContain('sandbox=""');
  expect(html).toContain("overflow-wrap:anywhere");
  expect(html).toContain("width=device-width");
});

it("distinguishes verified internal targets from external or unchecked links", () => {
  const content =
    '<h2>تهویهٔ بام</h2><p><a href="https://www.example.test/roof/#air">تهویه</a> <a href="https://example.test/other">صفحهٔ دیگر</a> <a href="https://else.test">بیرون</a></p>';
  const html = renderToStaticMarkup(
    createElement(ArticlePreview, {
      content,
      keyword: "تهویه بام",
      title: "تهویهٔ بام",
      structure: inspectArticleDraft(content),
      domain: "example.test",
      verifiedLinks: ["https://example.test/roof"],
    }),
  );
  expect(html).toContain("۲ لینک داخلی در متن");
  expect(html).toContain("۱ مورد با مقصدهای بررسی‌شده منطبق است");
});

it("flags repeated normalized Persian headings and uninformative link text in the editable draft", () => {
  const content =
    '<h2>تهويه</h2><h2>تهویه</h2><p><a href="https://example.com/">اینجا</a></p>';
  const html = renderToStaticMarkup(
    createElement(ArticlePreview, {
      content,
      title: "تهویه",
      keyword: "",
      structure: inspectArticleDraft(content),
    }),
  );
  expect(html).toContain("تیتر بخش تکراری");
  expect(html).toContain("مقصد را مشخص نمی‌کند");
});
