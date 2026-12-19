import { GscService } from "@/server/features/gsc/services/GscService";
import { gscSiteMatchesProjectDomain } from "@/server/features/gsc/gscProjectSite";
import {
  resolveDateRange,
  type GscPerformanceInput,
} from "@/server/features/gsc/searchAnalytics";
import {
  normalizeTopicText,
  isEditorialPage,
  sameSitePage,
  clusterLinkUrlKey,
} from "@/shared/contentClusters";
import { exactQueryMetrics } from "@/shared/articleCompetition";

export async function limited<T>(work: Promise<T>, fallback: T, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), ms);
      }),
    ]);
  } catch {
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}

// Compare two complete calendar months, excluding days that may still be provisional.
export function closedMonths(finalDay: string) {
  const d = new Date(finalDay + "T00:00:00Z");
  const year = d.getUTCFullYear();
  const month =
    d.getUTCMonth() +
    (d.getUTCDate() ===
    new Date(Date.UTC(year, d.getUTCMonth() + 1, 0)).getUTCDate()
      ? 1
      : 0);
  const period = (offset: number) => {
    const start = new Date(Date.UTC(year, month - offset, 1));
    const end = new Date(Date.UTC(year, month - offset + 1, 0));
    return {
      startDate: start.toISOString().slice(0, 10),
      endDate: end.toISOString().slice(0, 10),
      days: end.getUTCDate(),
    };
  };
  return { previous: period(2), current: period(1) };
}

type Request = Omit<GscPerformanceInput, "projectId">;
export async function projectSearch(projectId: string, domain: string) {
  const connection = await limited(
    GscService.getConnection(projectId),
    undefined,
    4500,
  );
  const status =
    connection === undefined
      ? "unavailable"
      : !connection
        ? "disconnected"
        : gscSiteMatchesProjectDomain(connection.siteUrl, domain)
          ? "connected"
          : "mismatch";
  const fetchRows = async (input: Request) => {
    if (status !== "connected" || !connection) return null;
    const response = await limited(
      GscService.getPerformance({
        ...input,
        projectId,
        type: "web",
        dataState: "final",
      }),
      null,
      11000,
    );
    if (!response || response.siteUrl !== connection.siteUrl) return null;
    return response.rows;
  };
  return { status, fetchRows } as const;
}
type Source = Awaited<ReturnType<typeof projectSearch>>;
export async function leadingQueries(source: Source) {
  const rows = await source.fetchRows({
    dateRange: "last_3_months",
    dimensions: ["query"],
    rowLimit: 100,
  });
  return (rows ?? []).flatMap((row) =>
    row.keys?.[0]
      ? [
          {
            term: row.keys[0],
            clicks: row.clicks,
            impressions: row.impressions,
          },
        ]
      : [],
  );
}

// Only normalized letters and digits enter RE2. Keep Persian spelling variants.
export function topicPattern(keyword: string) {
  const parts = normalizeTopicText(keyword).split(" ").filter(Boolean);
  if (!parts.length) return null;
  const word = parts.map((p) =>
    p.replaceAll("ی", "[یيى]").replaceAll("ک", "[کك]"),
  );
  const boundary = "[^\\p{L}\\p{N}]";
  return (
    "(^|" +
    boundary +
    ")" +
    word.join(boundary + "+([\\p{L}\\p{N}]+" + boundary + "+){0,3}") +
    "(" +
    boundary +
    "|$)"
  );
}
export async function loadPillarReport(
  source: Source,
  domain: string,
  keyword: string,
) {
  const range = resolveDateRange({ dateRange: "last_3_months" });
  const periods = closedMonths(range.endDate);
  const pattern = topicPattern(keyword);
  const query = {
    dimension: "query",
    operator: "includingRegex",
    expression: pattern ?? "",
  } as const;
  const topic = async (extra: Request) =>
    pattern
      ? source.fetchRows({ filters: [query], rowLimit: 1000, ...extra })
      : null;
  const month = (period: typeof periods.current) =>
    topic({
      startDate: period.startDate,
      endDate: period.endDate,
      dimensions: ["page"],
    });
  const [exact, related, pages, previous, current] = await Promise.all([
    keyword
      ? source.fetchRows({
          dateRange: "last_3_months",
          dimensions: ["query", "page"],
          filters: [
            { dimension: "query", operator: "equals", expression: keyword },
          ],
          rowLimit: 100,
        })
      : null,
    topic({ dateRange: "last_3_months", dimensions: ["query", "page"] }),
    source.fetchRows({
      dateRange: "last_3_months",
      dimensions: ["page"],
      rowLimit: 1000,
    }),
    month(periods.previous),
    month(periods.current),
  ]);
  const valid = (url?: string): url is string =>
    !!url &&
    url.length <= 1000 &&
    sameSitePage(url, domain) &&
    isEditorialPage(url) &&
    !!clusterLinkUrlKey(url);
  const pageRows = (rows: typeof pages) =>
    (rows ?? []).filter(
      (r) => r.keys?.length === 1 && valid(r.keys[0]) && r.impressions > 0,
    );
  const required = normalizeTopicText(keyword).split(" ");
  const relatedTerm = (term: string) => {
    const words = normalizeTopicText(term).split(" ");
    return words.some((word, start) => {
      if (word !== required[0]) return false;
      let cursor = start;
      return required.slice(1).every((part) => {
        const next = words.indexOf(part, cursor + 1);
        if (next < 0 || next - cursor > 4) return false;
        cursor = next;
        return true;
      });
    });
  };
  const terms = (related ?? []).filter(
    (r) =>
      r.keys?.length === 2 &&
      valid(r.keys[1]) &&
      relatedTerm(r.keys[0]) &&
      r.impressions > 0,
  );
  // The exact report may include tail rows missing from the broader limited query.
  const exactRows = (exact ?? terms).filter((row) => valid(row.keys?.[1]));
  const metrics = exactQueryMetrics(exactRows, domain, keyword);
  const all = [
    ...terms.filter((r) => r.keys?.[0] !== keyword),
    ...exactRows.filter((r) => r.keys?.[0] === keyword && r.impressions > 0),
  ];
  const info = {
    range,
    periods,
    exactAvailable: exact !== null,
    relatedAvailable: related !== null,
    pagesAvailable: pages !== null,
    monthlyAvailable: previous !== null && current !== null,
    capped:
      [related, pages, previous, current].some((r) => r?.length === 1000) ||
      exact?.length === 100,
    termCount: new Set(all.map((r) => normalizeTopicText(r.keys![0]))).size,
    pageCount: new Set(all.map((r) => clusterLinkUrlKey(r.keys![1]))).size,
  };
  const status =
    source.status === "connected" &&
    [exact, related, pages, previous, current].every((r) => !r)
      ? "unavailable"
      : source.status;
  return {
    status,
    metrics,
    info,
    all,
    pages: pageRows(pages),
    previous: pageRows(previous),
    current: pageRows(current),
  };
}
export type PillarReport = Awaited<ReturnType<typeof loadPillarReport>>;
