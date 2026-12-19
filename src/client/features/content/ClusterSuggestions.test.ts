import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { ClusterSuggestions } from "./ClusterSuggestions";

it("makes all batches of a large inventory reachable while respecting read-only access", () => {
  const html = renderToStaticMarkup(
    createElement(ClusterSuggestions, {
      pages: Array.from({ length: 201 }, (_, i) => ({
        url: "https://site.test/post/" + i,
        title: "مقاله " + i,
        kind: "navigation" as const,
      })),
      clusters: [],
      disabled: true,
      onChoose: vi.fn(),
    }),
  );
  expect(html).toContain("بعدی");
  expect(html).toContain("۲۰۱");
  expect(html).not.toContain("انتخاب به‌عنوان پیلار");
});
it("keeps category inventory and group members collapsed while including article titles", () => {
  const html = renderToStaticMarkup(
    createElement(ClusterSuggestions, {
      pages: [
        {
          url: "https://example.com/roof",
          title: "روف گاردن",
          kind: "category",
          bodyKind: "text",
          bodyTerms: ["روف", "گاردن"],
        },
        {
          url: "https://example.com/care",
          title: "نگهداری روف گاردن",
          kind: "article",
          bodyKind: "text",
          bodyTerms: ["روف", "گاردن", "نگهداری"],
        },
      ],
      clusters: [],
      disabled: false,
      onChoose: vi.fn(),
    }),
  );
  expect(html).toContain("نگهداری روف گاردن");
  expect(html).toContain("مقالهٔ شناسایی‌شده");
  expect(html.match(/<details[ >]/g)).toHaveLength(3);
  expect(html).toContain("صفحه‌های بدون گروه");
  expect(html).toContain("انتخاب به‌عنوان پیلار");
  expect(html).not.toMatch(/<details[^>]*\bopen/);
  expect(html).toContain("جست‌وجوی گروه با عنوان مقاله یا صفحه");
});
