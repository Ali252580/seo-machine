import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ArticleGenerationStatus } from "./ArticleGenerationStatus";

it("shows the web research step only when a search is requested", () => {
  const props = {
    pending: true,
    success: false,
    error: null,
    stage: "جست‌وجوی منابع وب",
  };
  expect(
    renderToStaticMarkup(
      createElement(ArticleGenerationStatus, { ...props, serpStep: true }),
    ),
  ).toContain("جست‌وجوی منابع وب برای نگارش");
  expect(
    renderToStaticMarkup(createElement(ArticleGenerationStatus, props)),
  ).not.toContain("جست‌وجوی منابع وب برای نگارش");
});

it("separates the editable research plan from the writing stage", () => {
  const html = renderToStaticMarkup(
    createElement(ArticleGenerationStatus, {
      pending: true,
      preparing: true,
      referenceStep: true,
      success: false,
      error: null,
      stage: "طراحی مقاله",
    }),
  );
  expect(html).toContain("تحلیل منابع و پیشنهاد ساختار مقاله");
  expect(html).not.toContain("نوشتن مقاله و لینک‌های داخلی");
});
it("announces the active writing step", () => {
  const html = renderToStaticMarkup(
    createElement(ArticleGenerationStatus, {
      pending: true,
      success: false,
      error: null,
      stage: "نگارش با SAM",
    }),
  );
  expect(html).toContain('aria-current="step"');
  expect(html).toContain("نوشتن مقاله و لینک‌های داخلی");
  expect(html).toContain("✓");
});
it("gives Persian recovery guidance and keeps technical details available", () => {
  const html = renderToStaticMarkup(
    createElement(ArticleGenerationStatus, {
      pending: false,
      success: false,
      error: new Error("INTERNAL_ERROR"),
      stage: "نگارش با SAM",
    }),
  );
  expect(html).toContain("کمی بعد دوباره تلاش کنید");
  expect(html).toContain("متن قبلی شما تغییر نکرده");
  expect(html).toContain("<details");
});
it("points to the workspace wallet without suggesting a paid retry", () => {
  const html = renderToStaticMarkup(
    createElement(ArticleGenerationStatus, {
      pending: false,
      preparing: true,
      success: false,
      error: new Error("INSUFFICIENT_CREDITS"),
      stage: "جست‌وجوی منابع وب",
    }),
  );
  expect(html).toContain('href="/billing"');
  expect(html).toContain("فضای کاری");
  expect(html).not.toMatch(/run out of credits|دکمهٔ نگارش را بزنید/);
});

it("links to the preview only after success", () => {
  const html = renderToStaticMarkup(
    createElement(ArticleGenerationStatus, {
      pending: false,
      success: true,
      error: null,
      stage: "نگارش با SAM",
    }),
  );
  expect(html).toContain('href="#article-preview"');
  expect(
    renderToStaticMarkup(
      createElement(ArticleGenerationStatus, {
        pending: false,
        success: false,
        error: null,
        stage: "بررسی شواهد",
      }),
    ),
  ).toBe("");
});
it("distinguishes a completed search from successfully reading pages", () => {
  const props = {
    pending: true,
    success: false,
    error: null,
    stage: "نگارش با SAM",
    serpStep: true,
    referenceStep: true,
  };
  const empty = renderToStaticMarkup(
    createElement(ArticleGenerationStatus, {
      ...props,
      research: { results: 0, read: 0, domains: 0, action: "بررسی نتیجه" },
    }),
  );
  expect(empty).toContain("نتیجهٔ قابل استفاده‌ای نداشت");
  expect(empty).toContain("بدون الگوی مشترک");
  expect(empty.match(/✓/g)).toHaveLength(2);
  const read = renderToStaticMarkup(
    createElement(ArticleGenerationStatus, {
      ...props,
      research: { results: 5, read: 3, domains: 2, action: "بررسی نتیجه" },
    }),
  );
  expect(read).toContain("متن ۳ منبع خوانده شد");
  expect(read).toContain("تیترهای ۲ سایت");
  expect(read).toContain("بررسی نتیجه");
});
