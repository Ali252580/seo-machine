import { articleEvidence, wordpressPage } from "./articleEvidence.fixture";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ArticleClusterSummary } from "./ArticleClusterSummary";

it("explains the workflow before research and shows every discovered page after research", () => {
  expect(renderToStaticMarkup(createElement(ArticleClusterSummary))).toContain(
    "پس از",
  );
  const evidence = articleEvidence({
    wordpressChecked: true,
    pages: Array.from({ length: 10 }, (_, id) =>
      wordpressPage(
        id,
        "Page " + id,
        "https://example.com/" + id,
        id === 9 ? "draft" : "publish",
      ),
    ),
  });
  const html = renderToStaticMarkup(
    createElement(ArticleClusterSummary, { evidence }),
  );
  expect(html).toContain("Page 9");
  expect(html).toContain("منتشرنشده");
  expect(html).toContain("حداکثر هشت نامزد");
  expect(html).toContain("نقشهٔ پیلار و کلاستر");
});
