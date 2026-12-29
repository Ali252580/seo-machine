import type { buildArticlePrompt } from "./buildArticlePrompt";
type Evidence = Parameters<typeof buildArticlePrompt>[2];
export function articleEvidence(overrides: Partial<Evidence> = {}): Evidence {
  return {
    wordpressChecked: false,
    pages: [],
    existingPage: null,
    searchConsole: { status: "not_connected" },
    analytics: { status: "not_connected" },
    rankTracking: { status: "not_tracked" },
    clusterPlan: null,
    internalLinks: [],
    discoveredPageCount: 0,
    articleDiscoveryUnavailable: false,
    linkRankingStatus: "not_connected",
    ...overrides,
  };
}

export function wordpressPage(
  id: number,
  rendered: string,
  link: string,
  status = "publish",
): Evidence["pages"][number] {
  return {
    id,
    kind: "page",
    slug: "page-" + id,
    title: { rendered },
    link,
    status,
  };
}
