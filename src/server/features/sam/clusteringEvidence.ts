import { normalizeEscapes } from "@/shared/urlEscapes";
import { projectSearch } from "@/server/features/content/pillarSearchConsole";
import { KeywordResearchService } from "@/server/features/keywords/services/KeywordResearchService";
import { pageKey } from "./setupPages";

export async function clusteringEvidence(
  projectId: string,
  domain: string | null,
) {
  const [source, saved] = await Promise.all([
    domain ? projectSearch(projectId, domain) : null,
    KeywordResearchService.getSavedKeywords({
      projectId,
      page: 1,
      pageSize: 50,
      sort: "createdAt",
      order: "desc",
    }).catch(() => null),
  ]);
  const rows = await source?.fetchRows({
    dateRange: "last_28_days",
    dimensions: ["query", "page"],
    rowLimit: 250,
  });
  const pairs = (rows ?? [])
    .flatMap((row) => {
      const [query, url] = row.keys ?? [];
      return query?.trim() && url && domain && pageKey(url, domain)
        ? [
            {
              query,
              url,
              clicks: row.clicks,
              impressions: row.impressions,
              position: row.position,
            },
          ]
        : [];
    })
    .slice(0, 40);
  const keywords = saved?.rows.map((r) => r.keyword) ?? [];
  const note = !source
    ? "دامنهٔ پروژه ثبت نشده است."
    : source.status === "disconnected"
      ? "سرچ کنسول متصل نیست."
      : source.status === "mismatch"
        ? "دامنهٔ سرچ کنسول با پروژه یکی نیست."
        : !rows
          ? "دریافت دادهٔ سرچ کنسول ناموفق بود."
          : !pairs.length
            ? "در ۲۸ روز گذشته جفت عبارت و صفحهٔ مناسب پیدا نشد."
            : "دادهٔ نهایی وب در ۲۸ روز گذشته از سرچ کنسول، " +
              pairs.length.toLocaleString("fa") +
              " جفت عبارت و صفحه.";
  return {
    pairs,
    keywords,
    connected: source?.status === "connected",
    savedAvailable: !!saved,
    note: note + (saved ? "" : " دریافت کلمات ذخیره‌شده ناموفق بود."),
  };
}

// Include verified examples even when the model omits the original landing pages.
export function clusteringSummary(
  data: Awaited<ReturnType<typeof clusteringEvidence>>,
  report = "",
) {
  const lines = data.pairs.slice(0, 4).map(
    ({ query, url }) =>
      "- " +
      query
        .replace(/[^\p{L}\p{N}\s‌-]/gu, " ")
        .replace(/\s+/gu, " ")
        .slice(0, 120) +
      " ← " +
      new URL(url).href,
  );
  return [data.note, ...lines, "", report].join("\n").slice(0, 12000);
}

export function registerClusteringSources(
  data: Awaited<ReturnType<typeof clusteringEvidence>>,
  used: string[],
  failures: Set<string>,
) {
  used.push("list_saved_keywords");
  if (data.connected) used.push("get_search_console_performance");
  if (!data.pairs.length) failures.add("get_search_console_performance");
  if (!data.savedAvailable) failures.add("list_saved_keywords");
}

export function previewByPage(
  data: Awaited<ReturnType<typeof clusteringEvidence>>,
) {
  const groups = new Map<string, Set<string>>();
  for (const { url, query } of data.pairs) {
    const key = normalizeEscapes(url);
    const terms = groups.get(key) ?? new Set<string>();
    terms.add(query);
    groups.set(key, terms);
  }
  return {
    note: data.note,
    savedCount: data.keywords.length,
    pages: Array.from(groups, ([url, terms]) => ({ url, terms: [...terms] })),
  };
}
