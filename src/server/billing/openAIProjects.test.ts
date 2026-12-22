import { expect, it } from "vitest";
import { openAIProjects } from "./openAIProjects";
it("includes zero-debit API spend across the entire range without assigning other workspaces by name", () => {
  const usage = {
    provider: "openai",
    organizationId: "one",
    projectId: "p",
    createdAt: "2026-03-01",
    rawCostMicros: 37,
    chargedCredits: 0,
  };
  const report = openAIProjects(
    [
      ...Array.from({ length: 501 }, () => usage),
      { ...usage, organizationId: "two" },
      { ...usage, provider: "other" },
    ],
    [{ id: "p", name: "shared", domain: "one.ir", organizationId: "one" }],
  );
  expect(report).toMatchObject([
    { id: "p", calls: 501, micros: 18537, credits: 0 },
    { id: "unassigned", calls: 1 },
  ]);
});
