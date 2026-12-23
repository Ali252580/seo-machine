import { it, expect } from "vitest";
import { automaticSkills, type SkillRun } from "@/shared/automaticSkills";
import { guide, groups } from "./automationGuide";
const runs: SkillRun[] = automaticSkills.map(({ name }, i) => ({
  name,
  status: "reviewed",
  report: "ok",
  tools: [],
  updatedAt: new Date(i * 1000).toISOString(),
}));
it("shows each configured skill once", () => {
  const names = groups.flatMap((g) => [...g.skills]);
  expect(names).toHaveLength(automaticSkills.length);
  expect(new Set(names)).toEqual(new Set(automaticSkills.map((s) => s.name)));
});
it("starts with project setup", () =>
  expect(guide([]).next).toBe("seo-project-setup"));
it("shows the latest report regardless of order", () =>
  expect(guide([runs[8], ...runs.slice(0, 8)])).toEqual({
    next: undefined,
    latest: runs[8],
    complete: 9,
  }));
it("points to incomplete work", () =>
  expect(
    guide(
      runs.map((r) =>
        r.name === "competitive-landscape" ? { ...r, status: "partial" } : r,
      ),
    ).next,
  ).toBe("competitive-landscape"));
