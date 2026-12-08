import { describe, expect, it } from "vitest";
import {
  REPORT_TEMPLATE_MAX_NAME_CHARS,
  REPORT_TEMPLATE_MAX_DESCRIPTION_CHARS,
  REPORT_TEMPLATE_MAX_INSTRUCTIONS_CHARS,
} from "@/types/schemas/report-templates";
import { presetDraft, presetWorksheet, reportPresets } from "./reportPresets";

describe("ready-made SEO report templates", () => {
  it("uses distinct project names and filenames", () => {
    expect(new Set(reportPresets.map((p) => p.name)).size).toBe(
      reportPresets.length,
    );
    expect(new Set(reportPresets.map((p) => p.id)).size).toBe(
      reportPresets.length,
    );
  });
  it.each(reportPresets)(
    "provides a storable brief and a matching offline worksheet for $id",
    (p) => {
      const draft = presetDraft(p),
        html = presetWorksheet(p);
      expect(draft.name.length).toBeLessThanOrEqual(
        REPORT_TEMPLATE_MAX_NAME_CHARS,
      );
      expect(draft.description.length).toBeLessThanOrEqual(
        REPORT_TEMPLATE_MAX_DESCRIPTION_CHARS,
      );
      expect(draft.instructions.length).toBeLessThanOrEqual(
        REPORT_TEMPLATE_MAX_INSTRUCTIONS_CHARS,
      );
      for (const section of p.sections) {
        expect(draft.instructions).toContain(section.title);
        expect(html).toContain(section.title);
        for (const f of section.fields)
          expect(html).toContain(`aria-label="${f}"`);
      }
      expect(html).toContain(p.source.url);
      expect(draft.instructions).toContain(p.source.url);
      expect(html).toContain('dir="rtl"');
      expect(html).toContain("@media print");
      expect(html).not.toMatch(/<script|<iframe|<img|<link /i);
    },
  );
});
