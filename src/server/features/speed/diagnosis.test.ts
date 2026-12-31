import { expect, it } from "vitest";
import { diagnose, orderedIssues, noEvidence } from "@/shared/speed/diagnosis";
import { fieldExplanation, type Finding, type Lab } from "@/shared/speed/model";
import { repairPlans } from "./repairPlans";
const issue = (
  rule: Finding["rule"],
  resource: string,
  ms: number | null = null,
): Finding => ({
  rule,
  resource,
  ms,
  bytes: null,
  proof: "",
  id: resource,
  priority: 1,
  auditKey: rule,
});
const lab: Lab = {
  device: "mobile",
  url: "https://example.org/",
  engine: "psi",
  at: "2026-12-31T12:00:00Z",
  score: 69,
  version: null,
  lcp: 4951,
  fcp: 1660,
  tbt: 96,
  cls: 0.02,
  si: 8300,
  passed: [],
  findings: [
    issue("cache", "/main.js"),
    issue("blocking", "/wp-content/uploads/fusion-scripts/a.js", 300),
    issue("blocking", "/wp-content/uploads/fusion-scripts/b.js", 600),
    issue("blocking", "/wp-content/themes/test/main.css", 420),
  ],
};
it("groups by location and remedy and ranks related slow metrics before cache", () => {
  const groups = orderedIssues(lab);
  expect(groups).toHaveLength(3);
  expect(groups[0].place).toContain("Fusion");
  expect(groups[0].items.map((x) => x.ms)).toEqual([600, 300]);
  expect(groups[1].place).toContain("قالب");
  expect(groups[2].rule).toBe("cache");
  expect(lab.findings[0].rule).toBe("cache");
});
it("names affected elements and avoids guessing a cause from a score", () => {
  expect(diagnose(issue("shift", "body > article.slideshow")).place).toBe(
    "اسلایدشو",
  );
  expect(
    diagnose(
      issue(
        "shift",
        "div.jet-carousel__item-inner > picture > img.jet-carousel__item-img",
      ),
    ).place,
  ).toBe("تصویر گردونهٔ Jet Carousel");
  expect(noEvidence({ ...lab, findings: [] })).toContain("عنصر LCP");
  expect(fieldExplanation(4918)).toContain("۴٫۹۲ ثانیه یا کمتر");
  expect(fieldExplanation(null)).not.toContain("ثانیه");
});
it("keeps per-page actions separate, escapes file names and stays within the output budget", () => {
  const plans = [
    { url: lab.url, lab },
    {
      url: lab.url + "two/",
      lab: { ...lab, findings: [issue("blocking", "/<script>")] },
    },
  ];
  const html = repairPlans(plans, 100000);
  expect(html).toContain("https://example.org/two/");
  expect(html).toContain("سایر مشکلات");
  expect(html).not.toContain("<script>");
  expect(html).toContain("&lt;script&gt;");
  expect(
    new TextEncoder().encode(repairPlans(plans, 1400)).length,
  ).toBeLessThanOrEqual(1400);
});
