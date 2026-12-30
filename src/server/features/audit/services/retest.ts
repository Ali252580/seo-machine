import robotsParser from "robots-parser";
import { sameSitePage } from "@/shared/contentClusters";
import { completedSnapshot } from "../repositories/completedSnapshot";
import { auditProgress } from "./auditProgress";
import { AppError } from "@/server/lib/errors";
import { nodePageFetch } from "@/server/lib/audit/node-fetch";
import { createCrawlThrottle } from "@/server/lib/audit/crawl-throttle";
import { crawlPage } from "@/server/workflows/site-audit-workflow-helpers";
import { runPageReporters } from "@/server/lib/audit/issues/page-reporters";

export async function retest(
  projectId: string,
  domain: string,
  auditId: string,
  offset: number,
) {
  const latest = await completedSnapshot(projectId);
  if (
    !latest ||
    latest.id !== auditId ||
    !sameSitePage(latest.startUrl, domain)
  )
    throw new AppError("CONFLICT");
  const before = await completedSnapshot(projectId, latest);
  if (!before) throw new AppError("CONFLICT");
  const unknown = auditProgress(latest, before).history.filter(
    (f) => f.change === "unknown",
  );
  const urls = [...new Set(unknown.map((f) => f.url))].filter((url) =>
    sameSitePage(url, domain),
  );
  const origin = new URL(latest.startUrl).origin;
  const path = origin + "/robots.txt";
  const response = await nodePageFetch(path, { timeoutMs: 6000, attempt: 1 });
  if (!response.ok && ![404, 410].includes(response.status))
    throw new AppError("CONFLICT");
  const rules = robotsParser(
    path,
    response.ok ? (await response.text()).slice(0, 512000) : "",
  );
  const agent = "OpenSEO-Audit";
  const allowed = (url: string) =>
    new URL(url).origin === origin && rules.isAllowed(url, agent) !== false;
  const until = Date.now() + 35000;
  const throttle = createCrawlThrottle(until, {
    intervalMs: Math.max(1, rules.getCrawlDelay(agent) ?? 1) * 1000,
    nextRequestAt: Date.now(),
    pausedUntil: 0,
    consecutiveRateLimits: 0,
    cooldownMs: 0,
  });
  const rows = [];
  for (const url of urls.slice(offset, offset + 3)) {
    const checked = await crawlPage(url, null, false, throttle, {
      fetcher: async (target) => {
        if (!allowed(target) || Date.now() >= until) throw Error("Unavailable");
        return nodePageFetch(target, { timeoutMs: 8000, attempt: 1 });
      },
    }).catch(() => null);
    const findings =
      checked && checked.fetchClass === "ok" ? runPageReporters(checked) : [];
    for (const item of unknown.filter((i) => i.url === url)) {
      const status =
        !checked || checked.fetchClass !== "ok"
          ? "unknown"
          : findings.some((f) => f.issueType === item.type)
            ? "persistent"
            : checked.isHtml &&
                checked.statusCode === 200 &&
                [
                  "missing-title",
                  "missing-meta-description",
                  "missing-h1",
                  "multiple-h1",
                  "canonicalized-page",
                  "noindex-page",
                  "broken-page",
                  "server-error",
                ].includes(item.type)
              ? "absent"
              : "unknown";
      rows.push({ url, type: item.type, status });
    }
  }
  return {
    rows,
    total: urls.length,
    next: offset + 3 < urls.length ? offset + 3 : null,
  };
}
