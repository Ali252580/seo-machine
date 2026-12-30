import { it, expect } from "vitest";
import { reviewTechnical, pageIdentity, evidenceFor } from "./auditValidity";
import { evaluateRun } from "@/shared/automationHealth";
const now = "2026-12-30T00:00:00Z";
const page = "https://test.example/%d8%aa";
const issue = {
  id: "i",
  pageUrl: page,
  issueType: "canonicalized-page",
  detailsJson: JSON.stringify({
    canonicalUrl: page
      .toUpperCase()
      .replace("HTTPS://TEST.EXAMPLE", "https://test.example"),
  }),
};
const ref = evidenceFor("a", issue);
it("AT01/03 removes only obsolete evidence, preserving missing coverage as unknown", () => {
  const items = Array.from({ length: 75 }, (_, n) => ({
    ...issue,
    id: "i" + n,
    pageUrl: page + n,
    detailsJson: JSON.stringify({
      canonicalUrl: n < 15 ? pageIdentity(page + n) : "https://other.example",
    }),
  }));
  const states = items.map((i) =>
    reviewTechnical(evidenceFor("a", i), items, "a", now, now),
  );
  expect(states.filter((x) => x === "obsolete")).toHaveLength(15);
  expect(states.filter((x) => x === "valid")).toHaveLength(60);
  expect(
    reviewTechnical(evidenceFor("a", items[20]), items, "b", now, now),
  ).toBe("needs_recheck");
  expect(reviewTechnical(ref, [], "a", now, now)).toBe("obsolete");
});
it("AT02 canonical keys keep reserved separators, path case and query", () => {
  expect(pageIdentity(page)).toBe(pageIdentity("https://test.example/ت"));
  expect(
    new Set(["%2F", "/", "A", "a", "a?q=1"].map((p) => pageIdentity(page + p)))
      .size,
  ).toBe(5);
});
it("AT04/05 separates historical and usable runs", () => {
  const run = {
    name: "keyword-research" as const,
    status: "reviewed" as const,
    report: "ok",
    tools: [],
    updatedAt: now,
  };
  expect(evaluateRun(run, Date.parse(now)).usable).toBe(false);
  expect(
    evaluateRun({ ...run, name: "seo-audit" }, Date.parse(now) + 31 * 86400000)
      .freshness,
  ).toBe("stale");
  expect(evaluateRun(undefined).status).toBe("never_run");
});
