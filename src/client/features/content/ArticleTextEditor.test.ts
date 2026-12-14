import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ArticleTextEditor } from "./ArticleTextEditor";
import { inspectArticleDraft } from "@/shared/articleDraft";

it("offers visual editing and an accessible HTML alternative", () => {
  const html = renderToStaticMarkup(
    createElement(ArticleTextEditor, { value: "<p>متن</p>", onChange() {} }),
  );
  expect(html).toContain('contentEditable="true"');
  expect(html).toContain('aria-multiline="true"');
  expect(html).toContain("ویرایش HTML");
});

it("preserves unsupported content as escaped source rather than executing it", () => {
  const html = renderToStaticMarkup(
    createElement(ArticleTextEditor, {
      value: "<img src=x onerror=alert(1)>",
      onChange() {},
    }),
  );
  expect(html).toContain("&lt;img");
  expect(html).not.toContain("<img");
  expect(html).not.toContain('contentEditable="true"');
});

it("shows the brief, live outline and verified destinations with the editor", () => {
  const value = "<h2>روش انتخاب</h2><h3>مقایسه گزینه‌ها</h3><p>متن راهنما</p>";
  const guidance = {
    keyword: "نگهداری بام",
    profile: "راهنمای انتخاب",
    brief: "برای مدیر ساختمان",
    template: ["معیارهای انتخاب"],
    targetWords: 1300,
    structure: inspectArticleDraft(value),
    links: [{ url: "https://example.test/guide", title: "راهنمای مرتبط" }],
  };
  const html = renderToStaticMarkup(
    createElement(ArticleTextEditor, { value, onChange() {}, guidance }),
  );
  expect(html).toContain('id="article-editor"');
  expect(html).toContain("برای مدیر ساختمان");
  expect(html).toContain("روش انتخاب");
  expect(html).toContain("مقایسه گزینه‌ها");
  expect(html).toContain("راهنمای مرتبط");
  expect(html).not.toContain("افزودن تیترها به متن");
  const empty = renderToStaticMarkup(
    createElement(ArticleTextEditor, {
      value: "",
      onChange() {},
      guidance: { ...guidance, structure: inspectArticleDraft("") },
    }),
  );
  expect(empty).toContain("افزودن تیترها به متن");
});
