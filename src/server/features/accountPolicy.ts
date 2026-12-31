import type { Feature } from "@/shared/accountAccess";
import { AppError } from "@/server/lib/errors";
const modules: Record<string, Feature> = {
  visibility: "ai-visibility",
  audit: "audit",
  lighthouse: "audit",
  speed: "audit",
  backlinks: "backlinks",
  domain: "domain",
  ahrefs: "domain",
  "rank-tracking": "rank-tracking",
  reports: "reports",
  reportTemplates: "reports",
  automation: "recommendations",
  sam: "sam",
  samAccess: "sam",
  samVercel: "sam",
  projectContext: "context",
  projectBrain: "context",
  keywordPillar: "clusters",
  clusterBlueprint: "clusters",
  contentClusters: "clusters",
  keywordPlans: "keywords",
  contentResearch: "content",
  articleImage: "content",
  webResearch: "content",
  wordpress: "content",
  searchMonitor: "search-performance",
  searchPerformance: "search-performance",
  keywords: "keywords",
};
const functions: Record<string, Feature> = {
  getQuickWins: "quick-wins",
  lookupBrand: "brand-lookup",
  explorePrompt: "prompt-explorer",
  getWritingPages: "content",
  getImportantPages: "context",
  refreshDashboardBacklinkSnapshot: "backlinks",
  getSavedKeywords: "saved",
  getSavedKeywordMatches: "saved",
  saveKeywords: "saved",
  exportSavedKeywords: "saved",
  updateSavedKeywordTags: "saved",
  updateSavedKeywordTag: "saved",
  deleteSavedKeywordTag: "saved",
  removeSavedKeywords: "saved",
  refreshSavedKeywordMetrics: "saved",
};
// Only use metadata injected by the server compiler, never client input or referrer.
export function serverFeature(meta: {
  name: string;
  filename: string;
}): Feature | undefined {
  const moduleName =
    meta.filename.replaceAll("\\", "/").split("/").pop()?.split(".")[0] ?? "";
  if (meta.name === "getProjectPageNames") return;
  return functions[meta.name] ?? modules[moduleName];
}
export function checkScope(
  blocked: readonly string[] | undefined,
  feature?: Feature,
) {
  if (blocked?.includes("account") || (feature && blocked?.includes(feature)))
    throw new AppError("FORBIDDEN");
}
export function toolFeature(name: string): Feature | undefined {
  if (name.includes("backlink")) return "backlinks";
  if (name.includes("rank_track")) return "rank-tracking";
  if (name.includes("report")) return "reports";
  if (name.includes("audit")) return "audit";
  if (name.includes("domain") || name === "get_ranked_keywords")
    return "domain";
  if (name.includes("project_context")) return "context";
  if (name.includes("saved_keywords") || name === "save_keywords")
    return "saved";
  if (name.includes("keyword") || name === "get_serp_results")
    return "keywords";
  if (
    [
      "get_search_console_performance",
      "inspect_urls",
      "get_search_opportunities",
    ].includes(name)
  )
    return "search-performance";
}
