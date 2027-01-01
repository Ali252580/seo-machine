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
  expect(html).toContain('referrerPolicy="no-referrer"');
  expect(html).toContain('href="#article-editor"');
  expect(html).toContain("دسکتاپ");
  expect(html).toContain("موبایل");
  expect(html).toContain("نمای خواندن تمام‌صفحه");
  expect(html).toContain('aria-haspopup="dialog"');
  expect(html).toContain("بزرگ‌تر کردن متن");
  expect(html).toContain("کوچک‌تر کردن متن");
  expect(html).toContain("font-size:19px");
  expect(html).toContain("82dvh");
});

it("renders the title as text and avoids repeating the first identical heading", () => {
  const content = "<h2>راهنمای بام</h2><p>متن مقاله</p>";
  const structure = inspectArticleDraft(content);
  const base = { content, keyword: "", structure };
  const distinct = renderToStaticMarkup(
    createElement(ArticlePreview, { ...base, title: "بام <نمونه>" }),
  );
  expect(distinct).toContain("&lt;h1&gt;بام &amp;lt;نمونه&amp;gt;&lt;/h1&gt;");
  const repeated = renderToStaticMarkup(
    createElement(ArticlePreview, { ...base, title: "راهنمای بام" }),
  );
  expect(repeated.match(/&lt;h1&gt;/g)).toHaveLength(1);
  expect(repeated).toContain("&lt;h1&gt;راهنمای بام&lt;/h1&gt;");
  expect(repeated).not.toContain("&lt;h2&gt;راهنمای بام");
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
