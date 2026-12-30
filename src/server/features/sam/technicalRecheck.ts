import { readSetupPage } from "@/server/lib/scrape";
import { analyzeHtml } from "@/server/lib/audit/page-analyzer";
import { pageIdentity } from "./auditValidity";
export function testFinding(
  kind: string,
  page: ReturnType<typeof analyzeHtml>,
  url: string,
) {
  switch (kind) {
    case "missing-title":
      return !page.title?.trim();
    case "missing-meta-description":
      return !page.metaDescription.trim();
    case "missing-h1":
      return !page.h1s.length;
    case "multiple-h1":
      return page.h1s.length > 1;
    case "canonicalized-page":
      return page.canonical && URL.canParse(page.canonical, url)
        ? pageIdentity(new URL(page.canonical, url).href) !== pageIdentity(url)
        : null;
    default:
      return null;
  }
}
export async function checkPage(url: string, kind: string, domain: string) {
  let hit: boolean | null = null;
  const { trace } = await readSetupPage(url, domain, (html, finalUrl) => {
    if (pageIdentity(url) !== pageIdentity(finalUrl)) return;
    hit = testFinding(kind, analyzeHtml(html, finalUrl, 200, 0), url);
  });
  return {
    hit: trace.status === 200 ? (hit as boolean | null) : null,
    at: new Date().toISOString(),
    status: trace.status,
  };
}
