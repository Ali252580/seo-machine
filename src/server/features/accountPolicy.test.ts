import { it, expect } from "vitest";
import { checkScope, serverFeature, toolFeature } from "./accountPolicy";
import { allowedPath, featureLabels } from "@/shared/accountAccess";
it("blocks project routes including nested paths and keeps other features available", () => {
  for (const key of Object.keys(featureLabels)) {
    const url = key === "ai" ? "/ai" : "/p/project/" + key + "/details";
    expect(allowedPath(url, [key])).toBe(false);
    expect(allowedPath(url, [])).toBe(true);
  }
  expect(allowedPath("/p/demo/rank-tracking", ["quick-wins"])).toBe(true);
  expect(allowedPath("/settings", ["account"])).toBe(false);
});
it.each([
  ["searchPerformance", "getQuickWins", "quick-wins"],
  ["searchPerformance", "getQueryInsights", "search-performance"],
  ["rank-tracking", "triggerRankCheck", "rank-tracking"],
  ["keywords", "researchKeywords", "keywords"],
  ["keywords", "getSavedKeywords", "saved"],
  ["ai-search", "lookupBrand", "brand-lookup"],
  ["ai-search", "explorePrompt", "prompt-explorer"],
  ["samVercel", "sendSamVercelMessage", "sam"],
  ["lighthouse", "getAuditLighthouseIssues", "audit"],
  ["reports", "getReport", "reports"],
  ["automation", "runProjectSkill", "recommendations"],
  ["articleImage", "generateArticleImage", "content"],
  ["projectBrain", "saveBrain", "context"],
  ["keywordPillar", "approvePillar", "clusters"],
  ["domain", "getDomainOverview", "domain"],
  ["backlinks", "getBacklinksRows", "backlinks"],
])("enforces %s/%s on the server", (file, name, key) => {
  const feature = serverFeature({
    filename: "src/serverFunctions/" + file + ".ts",
    name,
  });
  expect(feature).toBe(key);
  expect(() => checkScope([key], feature)).toThrow("FORBIDDEN");
  expect(() => checkScope([], feature)).not.toThrow();
});
it("checks API tool features and rejects suspended users even for ungated operations", () => {
  expect(() => checkScope(["account"])).toThrow("FORBIDDEN");
  expect(() => checkScope(["audit"], toolFeature("run_site_audit"))).toThrow(
    "FORBIDDEN",
  );
  expect(() =>
    checkScope(["rank-tracking"], toolFeature("run_rank_tracker")),
  ).toThrow("FORBIDDEN");
});
