import { sort as sortCopy } from "remeda";
import { sameSitePage } from "./contentClusters";

type Row = {
  keys?: string[];
  clicks: number;
  impressions: number;
  position: number;
};

export function pageIdentity(raw: string) {
  try {
    const url = new URL(raw);
    url.hash = "";
    return url.href;
  } catch {
    return raw;
  }
}

/** Compare impression-weighted positions in two adjacent 14-day windows. */
export function positionChanges(rows: Row[], end: string) {
  const endTime = Date.parse(end);
  const periods = new Map<string, { impressions: number; sum: number }[]>();
  for (const row of rows) {
    const [day, raw] = row.keys ?? [];
    const age = (endTime - Date.parse(day)) / 86400000;
    if (
      !raw ||
      !Number.isInteger(age) ||
      age < 0 ||
      age >= 28 ||
      !row.impressions
    )
      continue;
    const url = pageIdentity(raw);
    const pair = periods.get(url) ?? [
      { impressions: 0, sum: 0 },
      { impressions: 0, sum: 0 },
    ];
    const bucket = pair[age < 14 ? 1 : 0];
    bucket.impressions += row.impressions;
    bucket.sum += row.position * row.impressions;
    periods.set(url, pair);
  }
  return new Map(
    [...periods].flatMap(([url, [old, recent]]) =>
      old.impressions && recent.impressions
        ? [
            [
              url,
              old.sum / old.impressions - recent.sum / recent.impressions,
            ] as const,
          ]
        : [],
    ),
  );
}

export function exactQueryMetrics(rows: Row[], domain: string, query: string) {
  const pages = new Map<
    string,
    { url: string; clicks: number; impressions: number; position: number }
  >();
  for (const row of rows) {
    const [term, raw] = row.keys ?? [];
    if (
      term !== query ||
      !raw ||
      !sameSitePage(raw, domain) ||
      !(row.impressions > 0)
    )
      continue;
    const url = pageIdentity(raw);
    const item = pages.get(url) ?? {
      url,
      clicks: 0,
      impressions: 0,
      position: 0,
    };
    item.position =
      (item.position * item.impressions + row.position * row.impressions) /
      (item.impressions + row.impressions);
    item.impressions += row.impressions;
    item.clicks += row.clicks;
    pages.set(url, item);
  }
  return [...pages.values()];
}

export function suggestedPrimary(
  metrics: ReturnType<typeof exactQueryMetrics>,
) {
  const sorted = sortCopy([...metrics], (a, b) => b.clicks - a.clicks);
  return sorted.length >= 2 && sorted[0].clicks > sorted[1].clicks
    ? sorted[0].url
    : null;
}

export function comparisonKey(
  topicKey: string,
  urls: string[],
  drafts: string[],
) {
  return JSON.stringify([
    topicKey,
    sortCopy([...new Set(urls.map(pageIdentity))], (a, b) =>
      a.localeCompare(b),
    ),
    sortCopy([...new Set(drafts)], (a, b) => a.localeCompare(b)),
  ]);
}
