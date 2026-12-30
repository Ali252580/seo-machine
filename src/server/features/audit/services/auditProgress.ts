import { pageIdentity } from "@/shared/urlEscapes";
import { storedField } from "../../storedFields";
import { AUDIT_ISSUE_TYPES, type AuditIssueType } from "@/shared/audit-issues";

type Page = {
  url: string;
  title: string | null;
  statusCode: number | null;
  fetchClass: string;
  wordCount: number;
  isIndexable?: boolean;
};
type Issue = {
  id?: string;
  pageUrl: string;
  issueType: string;
  detailsJson: string | null;
};
export type AuditSnapshot = {
  id: string;
  startUrl: string;
  startedAt: string;
  pages: Page[];
  issueTotal?: number;
  issues: Issue[];
};

type Finding = {
  issueId?: string;
  detailsJson?: string | null;
  type: AuditIssueType;
  url: string;
  title: string | null;
  target: string | null;
  groupSize?: number;
  statusCode: number | null;
};
type Change = "new" | "persistent" | "observed" | "absent" | "unknown";
type AuditFinding = Finding & { change: Change };

// Changes in link discovery and site-wide group membership depend on crawl coverage.
// Report those findings, but don't infer a repair from absence in a later sample.
const crossPage = new Set([
  "duplicate-title",
  "duplicate-meta-description",
  "duplicate-content",
  "orphan-page",
  "deep-page",
  "redirect-loop",
  "redirect-chain",
]);
const excluded = new Set([
  "blocked-page",
  "rate-limited-page",
  "crawl-rate-limited",
]);
const priority = [
  "server-error",
  "broken-page",
  "redirect-loop",
  "broken-internal-link",
  "noindex-page",
  "canonical-conflict",
  "missing-title",
  "orphan-page",
  "duplicate-content",
  "duplicate-title",
  "missing-h1",
  "canonicalized-page",
  "redirect-chain",
];

function targetOf(issue: Issue) {
  if (issue.issueType !== "broken-internal-link") return null;
  try {
    const target = storedField(issue.detailsJson, "targetUrl");
    return typeof target === "string" ? target : null;
  } catch {
    return null;
  }
}

function duplicateSize(issue: Issue) {
  if (!issue.issueType.startsWith("duplicate-")) return;
  try {
    const n = storedField(issue.detailsJson, "groupSize");
    return typeof n === "number" && Number.isSafeInteger(n) && n >= 2
      ? Number(n)
      : undefined;
  } catch {
    return;
  }
}
function pageOrder(page?: Page) {
  if (!page) return 0;
  const path = new URL(page.url).pathname;
  if (
    page.isIndexable === false ||
    /\/(author|tag|category|archive|page)\//i.test(path)
  )
    return 2;
  return path === "/" ||
    /\/(services?|products?|contact)(?:\/|$)/i.test(path) ||
    /خدمات|اجرا|نصب|تعمیر|سفارش/.test(page.title ?? "")
    ? -1
    : 0;
}
function isIssueType(t: string): t is AuditIssueType {
  return Object.hasOwn(AUDIT_ISSUE_TYPES, t);
}
function indexSnapshot(snapshot: AuditSnapshot) {
  const origin = new URL(snapshot.startUrl).origin;
  const pages = new Map<string, Page>();
  for (const page of snapshot.pages) {
    try {
      const url = new URL(page.url);
      if (url.origin === origin && !url.username && !url.password)
        pages.set(pageIdentity(page.url), page);
    } catch {
      continue;
    }
  }
  const findings = new Map<string, Finding>();
  for (const issue of snapshot.issues) {
    const page = pages.get(pageIdentity(issue.pageUrl));
    if (
      !page ||
      page.fetchClass !== "ok" ||
      !page.statusCode ||
      excluded.has(issue.issueType) ||
      !isIssueType(issue.issueType)
    )
      continue;
    const target = targetOf(issue);
    const destination = target ? pages.get(pageIdentity(target)) : null;
    if (
      issue.issueType === "broken-internal-link" &&
      (!destination ||
        destination.fetchClass !== "ok" ||
        (destination.statusCode ?? 0) < 400)
    )
      continue;
    const type = issue.issueType;
    const key = JSON.stringify([
      pageIdentity(page.url),
      type,
      target && (pageIdentity(target) || target),
    ]);
    findings.set(key, {
      ...(issue.id
        ? { issueId: issue.id, detailsJson: issue.detailsJson }
        : {}),
      type,
      url: page.url,
      title: page.title,
      target,
      groupSize: duplicateSize(issue),
      statusCode: destination?.statusCode ?? page.statusCode,
    });
  }
  return { pages, findings };
}

function readable(page?: Page) {
  return (
    page?.fetchClass === "ok" &&
    page.statusCode !== null &&
    page.statusCode >= 200 &&
    page.statusCode < 300
  );
}

function comparable(item: Finding, other: Map<string, Page>) {
  const page = other.get(pageIdentity(item.url));
  if (!page || !readable(page) || crossPage.has(item.type)) return false;
  if (item.type === "server-error" || item.type === "broken-page") return true;
  // Older crawls don't persist isHtml. Require positive evidence of an HTML document.
  if (!page.title && !page.wordCount) return false;
  return !item.target || readable(other.get(pageIdentity(item.target)));
}

export function findingPriority(item: AuditFinding) {
  const rank = priority.indexOf(item.type);
  const tier =
    rank < 4 && rank >= 0
      ? 0
      : rank >= 0
        ? 1
        : AUDIT_ISSUE_TYPES[item.type].severity === "info"
          ? 3
          : 2;
  return (
    tier * 100 +
    (item.change === "new" ? 0 : 25) +
    (rank < 0 ? priority.length : rank)
  );
}

export function auditProgress(
  current: AuditSnapshot,
  baseline?: AuditSnapshot,
) {
  const now = indexSnapshot(current);
  const prior =
    baseline &&
    pageIdentity(baseline.startUrl) === pageIdentity(current.startUrl) &&
    baseline.startedAt < current.startedAt
      ? baseline
      : null;
  const previous = prior ? indexSnapshot(prior) : null;
  const counts = { new: 0, persistent: 0, observed: 0, absent: 0, unknown: 0 };
  const active: AuditFinding[] = [];
  const history: AuditFinding[] = [];
  for (const [key, item] of now.findings) {
    const change = previous?.findings.has(key)
      ? "persistent"
      : previous && comparable(item, previous.pages)
        ? "new"
        : "observed";
    counts[change]++;
    active.push({ ...item, change });
  }
  if (previous)
    for (const [key, item] of previous.findings) {
      if (now.findings.has(key)) continue;
      const change = comparable(item, now.pages) ? "absent" : "unknown";
      counts[change]++;
      history.push({ ...item, change });
    }
  active.sort(
    (a, b) =>
      findingPriority(a) - findingPriority(b) ||
      pageOrder(now.pages.get(pageIdentity(a.url))) -
        pageOrder(now.pages.get(pageIdentity(b.url))) ||
      a.url.localeCompare(b.url) ||
      a.type.localeCompare(b.type),
  );
  const matchedPages = [...now.pages.values()].filter(
    (p) =>
      p.fetchClass === "ok" &&
      previous?.pages.get(pageIdentity(p.url))?.fetchClass === "ok",
  ).length;
  return {
    currentAt: current.startedAt,
    previousAt: prior?.startedAt ?? null,
    baselineStats:
      prior && previous
        ? {
            raw: prior.issueTotal ?? prior.issues.length,
            invalid:
              (prior.issueTotal ?? prior.issues.length) - prior.issues.length,
            unique: previous.findings.size,
            skipped: prior.issues.length - previous.findings.size,
          }
        : null,
    counts,
    matchedPages,
    active,
    history,
  };
}

export function auditSummary(report: ReturnType<typeof auditProgress>) {
  const { active, history, ...metadata } = report;
  const picked = new Set<string>();
  const top: AuditFinding[] = [];
  for (const item of active) {
    if (picked.has(item.url)) continue;
    picked.add(item.url);
    top.push(item);
    if (top.length === 3) break;
  }
  return {
    ...metadata,
    top,
    examples: [...active, ...history].reduce<Record<string, AuditFinding[]>>(
      (groups, item) => {
        const list = (groups[item.change] ??= []);
        if (list.length < 10) list.push(item);
        return groups;
      },
      {},
    ),
  };
}
