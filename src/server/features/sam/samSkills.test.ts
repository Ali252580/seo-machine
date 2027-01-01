import { describe, expect, it } from "vitest";
import {
  articleWritingInstructions,
  buildSamSkillSource,
} from "@/server/features/sam/samSkills";

describe("buildSamSkillSource", () => {
  // Guards the real failure modes: a skill whose frontmatter breaks (build
  // throws), an internal repo-dev skill leaking into SAM, or the public set
  // silently shrinking because a glob or marking change dropped it.
  it("serves exactly the public product skills", async () => {
    const source = buildSamSkillSource();
    const names = (await source.list()).map((skill) => skill.name);

    expect(names).toEqual([
      "competitive-landscape",
      "competitor-analysis",
      "ga4-seo-measurement",
      "internal-link-architecture",
      "keyword-clustering",
      "keyword-research",
      "link-prospecting",
      "local-seo",
      "seo-audit",
      "seo-coach",
      "seo-project-setup",
      "technical-indexability",
      "editorial-intent",
      "editorial-outline",
      "editorial-draft",
      "editorial-copyedit",
      "editorial-claim-check",
      "editorial-seo-review",
      "editorial-release-gate",
    ]);

    const loaded = await source.load("seo-project-setup");
    expect(loaded?.body).toContain("Surface note: you are SAM");
  });
});

it("keeps editorial guidance, project evidence, and article output instructions together", () => {
  const {
    system: prompt,
    planningSystem,
    skills,
  } = articleWritingInstructions("باغبانی روی بام", "service");
  expect(skills).toEqual([
    "keyword-research",
    "keyword-clustering",
    "seo-audit",
    "seo-content",
    "internal-link-architecture",
  ]);
  expect(prompt).toContain('<skill name="seo-content">');
  expect(prompt).toContain("first-hand experience");
  expect(prompt).toContain("Selected writing profile: service");
  expect(prompt).toContain("1100–1500 word body");
  expect(articleWritingInstructions("", "guide").system).toContain(
    "Selected writing profile: guide",
  );
  expect(prompt).toContain("باغبانی روی بام");
  expect(prompt).toContain(
    '<skill name="keyword-research">\nChoose the reader',
  );
  expect(prompt).toContain(
    '<skill name="keyword-clustering">\nGive each section',
  );
  expect(prompt).toContain('<skill name="seo-audit">\nCheck facts');
  expect(prompt).toContain("نام محله‌ها، خدمات و مراحل کار");
  expect(planningSystem).toContain("باغبانی روی بام");
  expect(planningSystem).toContain("فقط یک شیء JSON");
  for (const stage of [planningSystem, prompt]) {
    expect(stage).toContain("دعوت به اقدام کوتاه");
    expect(stage).toContain("کمتر از دو سایت مستقل");
  }
  expect(prompt).toContain('<skill name="internal-link-architecture">');
  expect(prompt).not.toContain("Surface note: you are SAM");
  expect(prompt).toContain("ONLY the requested article body in Persian HTML");
});
