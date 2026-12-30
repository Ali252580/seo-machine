import { sort } from "remeda";
import { normalizeTopicText, sameSitePage } from "./contentClusters";
import { pageMatcher } from "./pageMatcher";
import { pageIdentity } from "./urlEscapes";
type Evidence = { url: string; source: string; weight: number };
export function resolveKeywordTarget(
  domain: string,
  pages: { url: string; title?: string | null }[],
  current: { keys?: string[]; impressions: number }[],
  ranks: { keyword: string; url: string | null; position: number | null }[],
) {
  const match = pageMatcher(domain, pages);
  const observed = new Map<string, Evidence[]>();
  function record(term: string, item: Evidence) {
    if (!sameSitePage(item.url, domain)) return;
    const key = normalizeTopicText(term);
    const list = observed.get(key) ?? [];
    list.push(item);
    observed.set(key, list);
  }
  for (const r of current)
    if (r.keys?.[1] && r.impressions > 0)
      record(r.keys[0], {
        url: r.keys[1],
        source: "سرچ کنسول",
        weight: 1000 + r.impressions,
      });
  for (const r of ranks)
    if (r.url && r.position)
      record(r.keyword, {
        url: r.url,
        source: "ردیابی رتبه",
        weight: 500 + 1 / r.position,
      });
  return (keyword: string) => {
    const candidates = new Map<string, Evidence>();
    function add(item: Evidence) {
      const id = pageIdentity(item.url);
      if (id && item.weight > (candidates.get(id)?.weight ?? -Infinity))
        candidates.set(id, item);
    }
    for (const item of observed.get(normalizeTopicText(keyword)) ?? [])
      add(item);
    match(keyword, (url, weight, focused) =>
      add({
        url,
        weight: focused ? weight + 150 : weight,
        source: focused
          ? "عنوان یا نشانی اختصاصی"
          : weight < 65
            ? "تطبیق موضوعی، نیازمند بررسی"
            : "عنوان یا نشانی صفحه",
      }),
    );
    const options = sort(
      Array.from(candidates.values()),
      (a, b) => b.weight - a.weight,
    );
    const first = options[0];
    const status =
      options.length > 1 &&
      !(first.weight >= 150 && first.weight < 500 && options[1].weight < 150)
        ? "MULTIPLE_CANDIDATES"
        : first
          ? "EXISTING_APPROPRIATE"
          : pages.some((p) => sameSitePage(p.url, domain))
            ? "NO_MATCH_IN_COVERED_INVENTORY"
            : "UNKNOWN";
    return {
      status,
      page: first?.url ?? null,
      source: first?.source ?? null,
      options: options.slice(0, 6),
    };
  };
}
export type Target = ReturnType<ReturnType<typeof resolveKeywordTarget>>;
