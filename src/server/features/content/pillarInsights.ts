import { sort } from "remeda";
import type { PillarReport } from "./pillarSearchConsole";
import {
  clusterLinkUrlKey,
  clusterSearchTopic,
  normalizeTopicText,
  estimatedPageIntent,
  type DiscoveredClusterPage as Page,
} from "@/shared/contentClusters";
import { pageTypeOf } from "@/shared/clusterPageType";
import { verifiedInventory } from "@/shared/clusterEvidence";

type Stats = { clicks: number; impressions: number; position: number };
const id = (url: string) => clusterLinkUrlKey(url)!;
function sum(a: Stats | undefined, b: Stats) {
  const impressions = (a?.impressions ?? 0) + b.impressions;
  const clicks = (a?.clicks ?? 0) + b.clicks;
  return {
    impressions,
    clicks,
    ctr: clicks / impressions,
    position:
      ((a ? a.position * a.impressions : 0) + b.position * b.impressions) /
      impressions,
  };
}
type Total = ReturnType<typeof sum>;
type Phrase = Total & { term: string };
function aliasesFor(checked: Page[]) {
  const valid = new Set(verifiedInventory(checked).map((p) => id(p.url)));
  const aliases = new Map<string, string>();
  for (const p of checked) {
    if (p.canonicalUrl && valid.has(id(p.canonicalUrl)))
      aliases.set(id(p.url), id(p.canonicalUrl));
  }
  return (url: string) => aliases.get(id(url)) ?? id(url);
}
function aggregate(
  rows: PillarReport["pages"],
  canonical: (url: string) => string,
) {
  const map = new Map<string, Total>();
  for (const row of rows) {
    const key = canonical(row.keys![0]);
    map.set(key, sum(map.get(key), row));
  }
  return map;
}
function pageTerms(
  rows: PillarReport["all"],
  canonical: (url: string) => string,
) {
  const terms = new Map<string, Map<string, Phrase>>();
  for (const row of rows) {
    const [term, url] = row.keys!;
    const key = canonical(url);
    const byTerm = terms.get(key) ?? new Map<string, Phrase>();
    const name = normalizeTopicText(term);
    byTerm.set(name, { term, ...sum(byTerm.get(name), row) });
    terms.set(key, byTerm);
  }
  return terms;
}
const band = (position: number) =>
  [1.5, 3.5, 5.5, 10.5, 20.5].findIndex((x) => position <= x);
// Compare only with other pages on this property in a similar position range.
export function ctrReference(key: string, pages: Map<string, Total>) {
  const page = pages.get(key);
  if (!page || page.impressions < 100 || band(page.position) < 0) return null;
  const peers = [...pages].filter(
    ([k, p]) =>
      k !== key &&
      p.impressions >= 50 &&
      band(page.position) === band(p.position),
  );
  const totals = peers.reduce<Total | undefined>(
    (acc, [, p]) => sum(acc, p),
    undefined,
  );
  if (peers.length < 3 || !totals || totals.impressions < 300) return null;
  return {
    ctr: totals.ctr,
    peers: peers.length,
    low:
      page.ctr < totals.ctr * 0.75 &&
      page.impressions * (totals.ctr - page.ctr) >= 5,
  };
}

function trend(
  previous: Total | undefined,
  current: Total | undefined,
  periods: PillarReport["info"]["periods"],
) {
  if (!previous || !current) return null;
  const clicksPerDay =
    current.clicks / periods.current.days -
    previous.clicks / periods.previous.days;
  const impressionsPerDay =
    current.impressions / periods.current.days -
    previous.impressions / periods.previous.days;
  return {
    previous,
    current,
    clicksPerDay,
    impressionsPerDay,
    positionGain: previous.position - current.position,
  };
}

const withinReach = (p: Stats) =>
  p.position >= 4 && p.position <= 20 && p.impressions >= 50;
function opportunities(
  terms: Phrase[],
  total: Total | undefined,
  benchmark: ReturnType<typeof ctrReference>,
  change: ReturnType<typeof trend>,
) {
  const focus = sort(
    terms.filter(withinReach),
    (a, b) => b.impressions - a.impressions,
  )[0];
  const falling =
    change && change.clicksPerDay <= -0.2 && change.previous.clicks >= 10;
  return {
    focus: focus ?? null,
    pageInReach: !!total && withinReach(total),
    declining: !!falling,
    lowCtr: !!benchmark?.low,
  };
}

export function pillarInsights(report: PillarReport, checked: Page[]) {
  const canonical = aliasesFor(checked);
  const pages = aggregate(report.pages, canonical);
  const previous = aggregate(report.previous, canonical);
  const current = aggregate(report.current, canonical);
  const terms = pageTerms(report.all, canonical);
  const conflicts = competingPages(verifiedInventory(checked), terms);
  const byPage = (url: string) => {
    const key = canonical(url);
    const phrases = sort(
      [...(terms.get(key)?.values() ?? [])],
      (a, b) => b.clicks - a.clicks || b.impressions - a.impressions,
    );
    const topic = phrases.reduce<Total | undefined>(
      (acc, p) => sum(acc, p),
      undefined,
    );
    const total = pages.get(key);
    const benchmark = ctrReference(key, pages);
    const change = trend(
      previous.get(key),
      current.get(key),
      report.info.periods,
    );
    const action = opportunities(phrases, total, benchmark, change);
    return {
      review: conflicts.some((c) =>
        c.pages.some((p) => canonical(p.url) === key),
      ),
      total: total ?? null,
      topic: topic ?? null,
      phrases: phrases.slice(0, 5),
      termCount: phrases.length,
      benchmark,
      change,
      action,
    };
  };
  const enrich = (page: Page) => {
    const phrases = terms.get(canonical(page.url));
    if (!phrases) return page;
    return {
      ...page,
      gsc: {
        terms: [...phrases.values()].slice(0, 500).map((p) => p.term),
        start: report.info.range.startDate,
        end: report.info.range.endDate,
      },
    };
  };
  // Popularity is a tiebreaker between relevant pages, never a substitute for matching text.
  const priority = (url: string) => {
    const key = canonical(url);
    const topic = [...(terms.get(key)?.values() ?? [])].reduce<
      Total | undefined
    >((acc, p) => sum(acc, p), undefined);
    const total = pages.get(key);
    return (
      (topic
        ? 10 + Math.log1p(topic.clicks) * 2 + Math.log1p(topic.impressions)
        : 0) +
      (total
        ? Math.min(
            3,
            Math.log1p(total.clicks) + Math.log1p(total.impressions) / 5,
          )
        : 0)
    );
  };
  return {
    byPage,
    enrich,
    priority,
    conflicts,
  };
}

function comparable(a: Page, b: Page) {
  const intentA = estimatedPageIntent(a.title),
    intentB = estimatedPageIntent(b.title);
  if (intentA && intentB && intentA !== intentB) return false;
  const first = pageTypeOf(a),
    second = pageTypeOf(b);
  return first === second || first === "unknown" || second === "unknown";
}
function competingPages(
  checked: Page[],
  terms: Map<string, Map<string, Phrase>>,
) {
  const byTerm = new Map<
    string,
    { url: string; title: string; stats: Phrase; page: Page }[]
  >();
  for (const page of checked) {
    for (const [term, stats] of terms.get(id(page.url)) ?? []) {
      if (stats.impressions < 10) continue;
      const rows = byTerm.get(term) ?? [];
      rows.push({ url: page.url, title: page.title, stats, page });
      byTerm.set(term, rows);
    }
  }
  const matches = [];
  for (const entries of byTerm.values()) {
    const ordered = sort(
      entries,
      (a, b) =>
        b.stats.clicks - a.stats.clicks ||
        b.stats.impressions - a.stats.impressions,
    );
    const pair = ordered.flatMap((first, i) =>
      ordered
        .slice(i + 1)
        .filter((second) => comparable(first.page, second.page))
        .map((second) => [first, second]),
    )[0];
    if (!pair) continue;
    matches.push({
      term: pair[0].stats.term,
      pages: pair.map(({ url, title, stats }) => ({ url, title, stats })),
    });
  }
  return sort(
    matches,
    (a, b) => b.pages[1].stats.impressions - a.pages[1].stats.impressions,
  ).slice(0, 10);
}

export function searchInventory(
  report: PillarReport,
  domain: string,
  existing: Page[],
) {
  const inventory = new Map<string, Page>();
  for (const row of [...report.pages, ...report.all]) {
    const url = row.keys!.at(-1)!;
    inventory.set(id(url), {
      url,
      title: clusterSearchTopic(url).slice(0, 180) || domain,
    });
  }
  for (const p of existing) {
    const key = id(p.url);
    if (key) inventory.set(key, { ...inventory.get(key), ...p });
  }
  return [...inventory.values()];
}
