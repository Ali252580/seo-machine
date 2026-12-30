import {
  clusterLinkUrlKey,
  clusterSearchTopic,
  isEditorialPage,
  normalizeTopicText,
  sameSitePage,
  clusterPageSchema,
  clusterReviewReason,
  type DiscoveredClusterPage as Page,
  type ContentCluster,
} from "@/shared/contentClusters";
import { isArchive, pageTypeOf } from "@/shared/clusterPageType";
import { topicCore, topicKey } from "@/shared/keywordStrategy";
import { verifiedInventory, supportsTopic } from "@/shared/clusterEvidence";
import { sort } from "remeda";
import type { pillarInsights } from "./pillarInsights";

const key = (url: string) => clusterLinkUrlKey(url);
const title = (p: Page) => p.title.split(/[|»｜]/)[0].trim();
const label = (p: Page) =>
  normalizeTopicText(title(p) + " " + clusterSearchTopic(p.url));
const local = (p: Page, domain: string) =>
  p.url.length <= 1000 &&
  sameSitePage(p.url, domain) &&
  isEditorialPage(p.url) &&
  !!key(p.url);
const generic = new Set(
  "سبز نمونه پروژه گالری ساخت تصاویر سوالات مشاوره اجرا اجرای عمومی درباره تماس خدمات صفحه برگه مقاله مقالات پروژه‌های طراحی هزینه آموزش قیمت تهران ایران شرکت خرید نصب تعمیر فروش راهنما دسته بندی contact about blog articles news category home page price product services guide for with how your".split(
    " ",
  ),
);
const terms = (s: string) => [
  ...new Set(
    topicCore(normalizeTopicText(s))
      .split(" ")
      .filter((t) => t.length >= 2 && !generic.has(t) && !/^\p{N}+$/u.test(t)),
  ),
];

// Use actual phrases as possible parents. Count each URL only once per phrase.
export function automaticTopics(
  domain: string,
  inventory: Page[],
  seeds: string[] | { saved: string[]; profile?: string },
  queries: { term: string; clicks: number; impressions: number }[],
  groups: ContentCluster[],
) {
  const { saved, profile = "" } = Array.isArray(seeds)
    ? { saved: seeds }
    : seeds;
  const candidates = new Map<
    string,
    { name: string; count: number; source: number }
  >();
  const add = (raw: string, source: number) => {
    const name = raw.trim();
    const id = normalizeTopicText(name);
    if (
      !id ||
      name.length > 100 ||
      id.split(" ").length > 6 ||
      !terms(id).length ||
      candidates.has(id)
    )
      return;
    candidates.set(id, { name, source, count: 0 });
  };
  saved.forEach((s) => add(s, 3));
  const demand = new Map<string, number>();
  for (const q of queries) {
    add(q.term, 2);
    demand.set(
      normalizeTopicText(q.term),
      Math.min(45, 10 + 4 * Math.log1p(q.clicks) + Math.log1p(q.impressions)),
    );
  }
  const labels = new Map<string, string>();
  for (const p of inventory) {
    if (!local(p, domain)) continue;
    const slug = clusterSearchTopic(p.url);
    if (!slug) continue;
    labels.set(key(p.url)!, label(p));
    add(title(p), 1);
    add(slug, 1);
    p.gsc?.terms.slice(0, 5).forEach((s) => add(s, 2));
  }
  for (const text of labels.values()) {
    const words = text.split(" ").slice(0, 40);
    const seen = new Set<string>();
    for (let i = 0; i < words.length; i++) {
      for (let n = 1; n <= 6 && n <= words.length - i; n++) {
        const phrase = words.slice(i, i + n).join(" ");
        const item = candidates.get(phrase);
        if (item && !seen.has(phrase)) {
          item.count++;
          seen.add(phrase);
        }
      }
    }
  }
  const business = " " + normalizeTopicText(profile) + " ";
  for (const [id, item] of candidates)
    if (item.count && id.includes(" ") && business.includes(" " + id + " "))
      item.source = Math.max(item.source, 2);
  const mapped = new Set(
    groups.flatMap((g) => g.pillar.pillarTopics ?? []).map(normalizeTopicText),
  );
  const weight = (p: { name: string; count: number; source: number }) =>
    (mapped.has(normalizeTopicText(p.name)) ? 0 : 1000) +
    (p.count > 1 ? 100 : 0) +
    p.source * 20 +
    (demand.get(normalizeTopicText(p.name)) ?? 0) +
    Math.min(p.count, 19) +
    (p.name.includes(" ") ? 5 : 0);
  return sort(
    [...candidates.values()].filter((p) => p.source > 1 || p.count >= 2),
    (a, b) => weight(b) - weight(a) || a.name.length - b.name.length,
  )
    .slice(0, 12)
    .map((p) => p.name);
}

export function inspectionList(
  domain: string,
  keyword: string,
  inventory: Page[],
  leaders: Page[],
  priority: (url: string) => number = () => 0,
) {
  const pages = new Map<string, Page>();
  const add = (p: Page) => {
    if (local(p, domain) && !pages.has(key(p.url)!)) pages.set(key(p.url)!, p);
  };
  leaders.forEach(add);
  const core = terms(keyword);
  if (!core.length) return [...pages.values()];
  const candidates = inventory
    .filter((p) => local(p, domain))
    .flatMap((p) => {
      const words = new Set(label(p).split(" "));
      const fromReport = !!p.gsc?.terms.some((term) => {
        const set = new Set(normalizeTopicText(term).split(" "));
        return core.every((t) => set.has(t));
      });
      if (!fromReport && !core.every((t) => words.has(t))) return [];
      const slug = normalizeTopicText(clusterSearchTopic(p.url)).split(" ");
      const extra = slug.filter(
        (t) => !normalizeTopicText(keyword).split(" ").includes(t),
      );
      return [
        {
          p,
          kind: extra[0] ?? "",
          length: slug.length,
          weight: priority(p.url),
        },
      ];
    });
  // Avoid filling the whole sample with near-identical project or product slugs.
  const seen = new Set<string>();
  const ordered = sort(
    candidates,
    (a, b) => b.weight - a.weight || a.length - b.length,
  );
  for (const { p, kind } of ordered) {
    if (pages.size >= 18) break;
    if (!seen.has(kind)) {
      add(p);
      seen.add(kind);
    }
  }
  for (const { p } of ordered) {
    if (pages.size >= 18) break;
    add(p);
  }
  return [...pages.values()];
}

const language = (p: Page) =>
  new URL(p.url).pathname
    .match(/^\/([a-z]{2}(?:-[a-z]{2})?)\//i)?.[1]
    ?.toLowerCase() ?? "";
function memberSupport({
  enough,
  direct,
  related,
  count,
  specific,
  keyword,
}: {
  enough: boolean;
  direct: boolean;
  related: boolean;
  count: number;
  specific: boolean;
  keyword: string;
}) {
  return (
    (enough && (direct || (related && count >= 3))) ||
    (specific && count >= 3 && topicKey(keyword).split(" ").length <= 2)
  );
}
export function suggestedMembers(
  domain: string,
  keyword: string,
  {
    pillar,
    aliases,
    analysis,
    semantic,
  }: {
    pillar: Page;
    aliases: string[];
    analysis?: ReturnType<typeof pillarInsights>;
    semantic?: (url: string) => boolean;
  },
  checked: Page[],
  groups: ContentCluster[],
) {
  const used = new Set(
    [
      ...groups.flatMap((g) => [g.pillar, ...g.pages].map((p) => p.url)),
      pillar.url,
      ...aliases,
    ].map(key),
  );
  const core = terms(keyword);
  const anchor = new Set(pillar.bodyTerms);
  const head = normalizeTopicText(title(pillar));
  const querySet = new Set(pillar.gsc?.terms.map(normalizeTopicText));
  const titles = new Set([head]);

  const results = verifiedInventory(checked).flatMap((page) => {
    if (
      !local(page, domain) ||
      used.has(key(page.url)) ||
      isArchive(pageTypeOf(page)) ||
      language(page) !== language(pillar) ||
      clusterReviewReason(pillar, page)
    )
      return [];
    const name = normalizeTopicText(title(page));
    if (
      !name ||
      name === head ||
      !new URL(page.url).pathname.replaceAll("/", "")
    )
      return [];
    const insight = analysis?.byPage(page.url);
    const shared =
      page.gsc?.start === pillar.gsc?.start &&
      page.gsc?.end === pillar.gsc?.end &&
      page.gsc?.terms.some((t) => querySet.has(normalizeTopicText(t)));
    const tokens = new Set(label(page).split(" "));
    const direct = supportsTopic(page, keyword);
    const related = !!semantic?.(page.url);
    const specific =
      core.length > 0 &&
      core.every((t) => tokens.has(t) && page.bodyTerms?.includes(t));
    const common = terms((page.bodyTerms ?? []).join(" ")).filter(
      (t) => t.length >= 4 && anchor.has(t) && !core.includes(t),
    );
    const enough = !!(specific || shared || insight?.topic);
    if (
      !memberSupport({
        enough,
        direct,
        related,
        count: common.length,
        specific,
        keyword,
      })
    )
      return [];
    const reason = insight?.topic
      ? "عبارت مرتبط در سرچ کنسول و متن صفحه"
      : shared
        ? "عبارت مشترک در سرچ کنسول و متن مرتبط"
        : direct
          ? "موضوع در متن و عنوان یا نشانی صفحه دیده شد"
          : "متن مرتبط با پیلار · " + common.slice(0, 3).join("، ");
    return [
      {
        page: clusterPageSchema.parse(page),
        insight: insight ?? null,
        reason: related ? reason + " · تأیید معنایی" : reason,
        score:
          Number(related) * 2 +
          (analysis?.priority(page.url) ?? 0) +
          Number(!!insight?.action.focus) * 3 +
          Number(!!insight?.action.lowCtr) * 2 +
          Number(!!insight?.action.declining) * 2 +
          Number(!!shared) * 4 +
          Number(direct) * 2 +
          Number(pageTypeOf(page) === "article"),
        name,
      },
    ];
  });
  return sort(
    results,
    (a, b) =>
      b.score - a.score || (b.page.bodyWords ?? 0) - (a.page.bodyWords ?? 0),
  )
    .filter((r) => {
      if (titles.has(r.name)) return false;
      titles.add(r.name);
      return true;
    })
    .slice(0, 10)
    .map(({ page, reason, insight }) => ({ page, reason, insight }));
}
