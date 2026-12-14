import { expect, it } from "vitest";
import {
  articleHtml,
  articlePreviewHtml,
  articleRequestSummary,
  requireGeneratedArticle,
} from "./articleChatUtils";
it("rejects empty or conversational responses instead of replacing the draft", () => {
  for (const response of [
    "",
    "موضوع مقاله را بفرستید",
    "برای این درخواست پاسخی دریافت نشد.",
  ]) {
    expect(() => requireGeneratedArticle(response)).toThrow(
      "پیش‌نویس قبلی حفظ شده",
    );
  }
  expect(
    requireGeneratedArticle("```html\n<h2>موضوع</h2><p>متن مقاله</p>\n```"),
  ).toBe("<h2>موضوع</h2><p>متن مقاله</p>");
});

it("rejects a truncated response even if it contains valid article markup", () => {
  expect(() =>
    requireGeneratedArticle("<h2>موضوع</h2><p>بخش اول</p>", "length"),
  ).toThrow("سقف پاسخ");
});

it.each([
  "<h2>این صفحه برای چه جست‌وجویی ساخته شده است؟</h2><p>آرامکس در غرب تهران خدمات لوله‌کشی ارائه می‌کند.</p>",
  "<p>به همین دلیل، این صفحه باید هم مفهوم خدمت را روشن کند.</p>",
  "<h2>برای تماس چه اطلاعاتی آماده باشد؟</h2><p>آماده‌سازی برای تماس.</p>",
  "<h2>چه اطلاعاتی برای برآورد نوع کار لازم است</h2><p>محل دقیق مشکل را بنویسید.</p>",
  "<p>اگر در غرب تهران با نشتی روبه‌رو هستید، بهترین کار این است که مشکل را به‌صورت دقیق توصیف کنید تا ارزیابی فنی بر همان اساس انجام شود.</p>",
  "<h2>محدودهٔ ارائه در غرب تهران</h2><p>در این پروژه، خدمت به‌صورت محلی برای غرب تهران تعریف شده است. اگر مشکل شما در همین محدوده است، این صفحه برای همان نیاز نوشته شده است.</p>",
  "<p>اگر بعد از خواندن این صفحه هنوز مطمئن نیستید مشکل شما در کدام بخش لوله‌کشی قرار می‌گیرد، بهترین قدم این است که نشانه‌ها را دقیق‌تر توصیف کنید تا بررسی تخصصی بر همان پایه انجام شود.</p>",
])("keeps editorial notes out of the saved draft (%s)", (fragment) => {
  expect(() =>
    requireGeneratedArticle(`<h2>خدمات لوله‌کشی</h2>${fragment}`),
  ).toThrow("پیش‌نویس قبلی حفظ شده");
});

it("accepts a reader-facing service area and specific repair information", () => {
  const draft =
    "<h2>خدمات لوله‌کشی در غرب تهران</h2><p>آرامکس در صادقیه، پونک و جنت‌آباد خدمات لوله‌کشی ارائه می‌کند.</p><h2>علت افت فشار آب</h2><p>وقتی فقط یک شیر افت فشار دارد، بررسی از همان شیر و مسیر متصل به آن شروع می‌شود.</p>";
  expect(requireGeneratedArticle(draft)).toBe(draft);
});

it("accepts search intent as the actual subject of an article", () => {
  const draft =
    "<h2>هدف جست‌وجو چیست؟</h2><p>هدف جست‌وجو نتیجه‌ای است که خواننده انتظار دارد پیدا کند.</p>";
  expect(requireGeneratedArticle(draft)).toBe(draft);
});

it("keeps canonical verified internal links and preserves the words of other links", () => {
  const verified = "https://site.test/%D8%A2%D8%A8/";
  const draft =
    '<h2>آب</h2><p><a href="https://site.test/%d8%a2%d8%a8">راهنمای آب</a> و <a href="https://site.test/%D8%A2%D8%A8/">تکرار</a> و <a href="https://other.test/source">منبع ناشناخته</a></p>';
  expect(requireGeneratedArticle(draft, "stop", [verified])).toBe(
    `<h2>آب</h2><p><a href="${verified}">راهنمای آب</a> و تکرار و منبع ناشناخته</p>`,
  );
});

it("summarizes an article request without exposing its long evidence URL", () => {
  expect(
    articleRequestSummary(
      "برای کلمهٔ «تعمیر کولر آبی» و عنوان «تعمیر کولر» یک متن بنویس. شواهد واقعی پیش از نگارش: https://example.com/a",
    ),
  ).toEqual({
    keyword: "تعمیر کولر آبی",
    title: "تعمیر کولر",
  });
  expect(articleRequestSummary("سلام")).toBeNull();
});

it("previews passive article HTML and rejects active markup", () => {
  expect(articleHtml("```html\n<h2>عنوان</h2><p>متن</p>\n```")).toBe(
    "<h2>عنوان</h2><p>متن</p>",
  );
  expect(articleHtml('<h2>عنوان</h2><p onclick="alert(1)">متن</p>')).toBeNull();
  expect(
    articlePreviewHtml('<h2>عنوان</h2><p onclick="alert(1)">متن</p>'),
  ).not.toBeNull();
});
