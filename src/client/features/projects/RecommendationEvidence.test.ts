import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { it, expect, vi } from "vitest";
import { RecommendationEvidence, rivalDetails } from "./RecommendationEvidence";
vi.mock("@/client/components/table/url", () => ({}));
const example =
  "تصاویر روف گاردن · دسکتاپ · کل ایران · ما — ← ۴ · example.com — ← ۲ · رقیب بالاتر است · عنوان صفحه · سرچ کنسول صفحه در ۲۸ روز، همهٔ دستگاه‌ها، 1 کلیک و 96 نمایش";
it("separates device observations from site-wide search metrics without inventing a baseline", () => {
  const parsed = rivalDetails(example);
  expect(parsed?.rows[0]).toEqual({ name: "ما", previous: "—", current: "۴" });
  expect(parsed?.rest).toEqual(["رقیب بالاتر است", "عنوان صفحه"]);
  const body = renderToStaticMarkup(
    createElement(RecommendationEvidence, { text: example }),
  );
  expect(body).toContain("نامشخص");
  expect(body).toContain("۹۶ نمایش");
  expect(body).toContain("۱ کلیک");
});
it("does not lose historical text on nonstandard evidence", () => {
  const text = "خبر · دادهٔ محدود · سایت";
  expect(rivalDetails(text)).toBeNull();
  expect(
    renderToStaticMarkup(createElement(RecommendationEvidence, { text })),
  ).toContain(text);
});
