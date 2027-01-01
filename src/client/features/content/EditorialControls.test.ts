import { test, expect, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { suggestedOutline, type Plan } from "@/shared/editorial";
import { OutlineEditor } from "./OutlineEditor";
import { PatchLine } from "./PatchLine";

const plan: Plan = {
  intent: "service",
  locale: "fa",
  action: "new",
  audience: "مشتری",
  question: "درخواست خدمت",
  value: "توضیح مراحل ثبت درخواست",
  outline: suggestedOutline("service", "fa", "طراحی"),
  links: [],
  voice: [],
  demand: [],
  approved: true,
  revision: "1",
};
test("locked rows have explicit controls and untrusted titles render as text", () => {
  const rows = plan.outline.map((r, i) =>
    i ? r : { ...r, locked: true, heading: "<script>test</script>" },
  );
  const change = vi.fn();
  const html = renderToStaticMarkup(
    createElement(OutlineEditor, { rows, setRows: change, selected: [] }),
  );
  expect(html).toContain("بازکردن قفل");
  expect(html).toContain("&lt;script&gt;");
  expect(html).not.toContain("<script>");
  expect(html).toContain("افزودن بخش");
  expect(change).not.toHaveBeenCalled();
});
test("line patch shows an explicit cost, stays disabled when no line edits are supplied and never submits during render", () => {
  const request = vi.fn();
  const html = renderToStaticMarkup(
    createElement(PatchLine, {
      plan,
      report: {
        draft: {
          title: "نمونه",
          meta: "توضیحات",
          blocks: [{ id: "B1", text: "یک سطر", claimIds: [], links: [] }],
        },
      },
      ready: true,
      pending: false,
      request,
      line: "B1.0",
      selectLine: vi.fn(),
      revisionNote: "",
      note: vi.fn(),
    }),
  );
  expect(html).toContain("اعتبار");
  expect(html).toContain('value="B1.0"');
  expect(html).toMatch(/<button[^>]*disabled/);
  expect(request).not.toHaveBeenCalled();
});
