import { sort } from "remeda";
import type { SavedKeywordRow } from "@/types/keywords";
import { phraseKey } from "./iranKeywordResearch";
import { topicCore, topicKey, groupKeywords } from "./keywordStrategy";
import {
  matchPlanPages,
  planAssignments,
  type KeywordPlan,
} from "./keywordPlan";
import {
  clusterLinkUrlKey,
  type ContentCluster,
  type DiscoveredClusterPage,
} from "./contentClusters";

type Market = Pick<SavedKeywordRow, "locationCode" | "languageCode">;
function scopedKey(item: Market, text: string) {
  return [item.locationCode, item.languageCode.toLowerCase(), text].join("|");
}
function usedTerms(plans: KeywordPlan[]) {
  const used = new Set<string>();
  for (const plan of plans)
    for (const page of plan.pages)
      for (const term of [page.keyword, ...page.secondary])
        used.add(scopedKey(plan, topicKey(term)));
  return used;
}
const broad = new Set(
  "سبز خرید قیمت فروش خدمات آموزش طراحی عکس مقاله راهنما محصول محصولات انواع نصب تعمیر ساخت سفارش بهترین تهران ایران سایت اجرا اجرای cost price service how best buy".split(
    " ",
  ),
);
function coreOf(text: string) {
  return topicCore(text)
    .replace(/^(?:what is |how to |cost of |price of |buy )/u, "")
    .trim();
}
function coreRank(row: SavedKeywordRow) {
  const key = phraseKey(row.keyword);
  return (
    Number(key === coreOf(key)) * 2 + Number(topicKey(key) === coreOf(key))
  );
}
function compare(a: SavedKeywordRow, b: SavedKeywordRow) {
  return (
    coreRank(b) - coreRank(a) ||
    a.keyword.length - b.keyword.length ||
    (b.searchVolume ?? 0) - (a.searchVolume ?? 0) ||
    a.id.localeCompare(b.id)
  );
}

// Only use a real saved phrase as a parent. Shared generic words alone never create a branch.
function branchesFor(rows: SavedKeywordRow[]) {
  const roots = new Map<string, SavedKeywordRow>();
  const sorted = sort(rows, compare);
  for (const row of sorted) {
    const core = coreOf(row.keyword);
    const id = scopedKey(row, core);
    if (core && !broad.has(core) && !roots.has(id)) roots.set(id, row);
  }
  const groups = new Map<SavedKeywordRow, SavedKeywordRow[]>();
  for (const row of sorted) {
    const words = coreOf(row.keyword).split(" ");
    let root: SavedKeywordRow | undefined;
    // Prefer a broad explicit parent, then an exact shared core, never a partial token.
    for (let size = 1; size <= Math.min(words.length, 8) && !root; size++) {
      for (let i = 0; i + size <= words.length; i++) {
        const core = words.slice(i, i + size).join(" ");
        const candidate = roots.get(scopedKey(row, core));
        if (!candidate) continue;
        if (
          size < words.length &&
          (size === 1 || phraseKey(candidate.keyword) !== core)
        )
          continue;
        root = candidate;
        break;
      }
    }
    if (!root) continue;
    const group = groups.get(root) ?? [];
    group.push(row);
    groups.set(root, group);
  }
  return groups;
}
type Entry = KeywordPlan["pages"][number];
function buildBranch(pillar: SavedKeywordRow, candidates: SavedKeywordRow[]) {
  const terms = [pillar, ...candidates.filter((r) => r.id !== pillar.id)].slice(
    0,
    50,
  );
  const mapping = groupKeywords(terms, pillar);
  const included = terms.filter((t) => mapping[t.id]);
  const names = new Map(included.map((r) => [r.id, r.keyword]));
  const entries: Entry[] = planAssignments(
    included,
    pillar.id,
    mapping,
    {},
  ).map((g) => ({
    keyword: names.get(g.head)!,
    secondary: g.terms.map((k) => names.get(k)!),
    format: g.format,
  }));
  return { pillar, terms: included, entries };
}

type Input = {
  projectId: string;
  rows: SavedKeywordRow[];
  plans: KeywordPlan[];
  inventory: DiscoveredClusterPage[];
  domain: string;
  clusters: ContentCluster[];
};
export function suggestArchitecture({
  projectId,
  rows,
  plans,
  inventory,
  domain,
  clusters,
}: Input) {
  const used = usedTerms(plans);
  const unique = new Map<string, SavedKeywordRow>();
  for (const row of rows) {
    const key = phraseKey(row.keyword);
    if (!key || row.projectId !== projectId) continue;
    unique.set(scopedKey(row, key), row);
  }
  const all = [...unique.values()];
  const remaining = all.filter(
    (row) => !used.has(scopedKey(row, topicKey(row.keyword))),
  );
  const branches = [];
  const assigned = new Set<string>();
  for (const [pillar, candidates] of branchesFor(remaining)) {
    if (candidates.length < 2 || !candidates.includes(pillar)) continue;
    const proposal = buildBranch(pillar, candidates);
    if (proposal.terms.length < 2) continue;
    branches.push(proposal);
    for (const term of proposal.terms) assigned.add(term.id);
  }
  const evidence = [
    ...branches,
    ...plans.map((plan) => ({ pillar: plan, entries: plan.pages })),
  ];
  const hits = branches.length
    ? matchPlanPages(
        evidence.flatMap((b) => b.entries),
        inventory,
        domain,
      )
    : [];
  const counts = new Map<string, number>();
  const mapped = new Set(
    clusters
      .flatMap((c) => [c.pillar, ...c.pages])
      .map((p) => clusterLinkUrlKey(p.url)),
  );
  let index = 0;
  for (const branch of evidence) {
    for (const page of hits
      .slice(index, index + branch.entries.length)
      .flat()) {
      const url = clusterLinkUrlKey(page.url);
      if (!url) continue;
      const key = scopedKey(branch.pillar, url);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    index += branch.entries.length;
  }
  index = 0;
  const proposals = branches.map(({ entries: pages, ...branch }) => ({
    ...branch,
    pages: pages.map((entry) => {
      const matches = hits[index++];
      const collision =
        matches.length > 1 ||
        matches.some(
          (p) =>
            (counts.get(
              scopedKey(branch.pillar, clusterLinkUrlKey(p.url) ?? ""),
            ) ?? 0) > 1,
        );
      return {
        ...entry,
        matches,
        collision,
        alreadyMapped: matches.some((p) =>
          mapped.has(clusterLinkUrlKey(p.url)),
        ),
      };
    }),
  }));
  return {
    proposals: sort(
      proposals,
      (a, b) => b.terms.length - a.terms.length || compare(a.pillar, b.pillar),
    ),
    planned: all.length - remaining.length,
    unassigned: remaining.filter((r) => !assigned.has(r.id)),
  };
}
export type ArchitectureBranch = ReturnType<
  typeof suggestArchitecture
>["proposals"][number];
