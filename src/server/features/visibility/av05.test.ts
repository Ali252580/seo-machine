import { it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Cards, Evidence } from "@/client/features/visibility/Findings";
it("AV-05 displays service limitations and the path from blocker to evidence", () => {
  const html = renderToStaticMarkup(createElement(Cards, {}));
  expect(html).toContain("بررسی نشده");
  expect(html).toContain("ثبت مستقیم در دسترس نیست");
  const card = renderToStaticMarkup(
    createElement(Evidence, {
      action: true,
      at: "2026-12-01",
      row: {
        url: "https://example.com/",
        rule: 1,
        state: "fail",
        severity: "critical",
        evidence: "خط ۲",
      },
    }),
  );
  for (const label of [
    "مشاهده راه رفع",
    "خط ۲",
    "راه رفع",
    "بحرانی",
    "مسئول پیشنهادی",
  ])
    expect(card).toContain(label);
});
