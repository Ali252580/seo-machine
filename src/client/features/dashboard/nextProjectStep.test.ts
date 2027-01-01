import { it, expect } from "vitest";
import { nextProjectStep } from "./nextProjectStep";
const site = "example.org";
const clean = { status: "completed", pagesCrawled: 5, totalIssueTypes: 0 };
it("offers setup before analysis and keeps running audits visible", () => {
  expect(nextProjectStep(null, true, null).to).toMatch(/settings$/);
  expect(nextProjectStep(site, false, null).to).toMatch(/integrations$/);
  expect(
    nextProjectStep(site, false, { ...clean, status: "running" }).to,
  ).toMatch(/audit$/);
});
it("only suggests opportunities for a completed crawl with pages and no issues", () => {
  for (const state of [
    null,
    undefined,
    { ...clean, status: "failed" },
    { ...clean, pagesCrawled: 0 },
    { ...clean, totalIssueTypes: 1 },
  ])
    expect(nextProjectStep(site, true, state).to).toMatch(/audit$/);
  expect(nextProjectStep(site, true, clean).to).toMatch(/recommendations$/);
});
