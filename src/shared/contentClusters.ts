import { isArchive, pageTypeOf, archiveMismatch } from "./clusterPageType";
import { sort } from "remeda";
import {
  sameSitePage,
  clusterLinkSources,
  isEditorialPage,
  clusterLinkUrlKey,
  type ContentCluster,
  type DiscoveredClusterPage,
} from "./clusterPages";
export {
  clusterPageSchema,
  contentClustersSchema,
  type ContentCluster,
  discoveryLabels,
  discoveredClusterPageSchema,
  type DiscoveredClusterPage,
  mergeDiscoveredPages,
  clusterSearchTopic,
  sameSitePage,
  isEditorialPage,
  matchesClusterPage,
  normalizeTopicText,
  sameTopicTitle,
  titleOverlap,
  clusterLinkUrlKey,
  clusterLinkSources,
} from "./clusterPages";
import {
  description,
  differentLocales,
  weakTerms,
  languagePath,
  editorialOverlap,
} from "./clusterAnalysis";
export { estimatedPageIntent, editorialOverlap } from "./clusterAnalysis";
function commonTerms(left: Set<string>, right: Set<string>) {
  return [...left].filter((word) => right.has(word));
}

function pillarMatch(
  pillar: DiscoveredClusterPage,
  page: DiscoveredClusterPage,
): { score: number; reason: string; review?: boolean } {
  if ([pillar, page].some((p) => p.bodyKind && p.bodyKind !== "text"))
    return { score: 0, reason: "متن کافی برای پیشنهاد خودکار ندارد." };
  if (
    clusterLinkUrlKey(pillar.canonicalUrl ?? pillar.url) ===
    clusterLinkUrlKey(page.canonicalUrl ?? page.url)
  )
    return { score: 0, reason: "نشانی اصلی مشترک است." };
  const hub = description(pillar),
    candidate = description(page);
  const none = { score: 0, reason: "ارتباط نیازمند بررسی دستی" };
  if (hub.host !== candidate.host || hub.identity === candidate.identity)
    return none;
  if (hub.locale && candidate.locale && hub.locale !== candidate.locale)
    return { score: 0, reason: "نسخه‌های زبانی متفاوت را جداگانه بررسی کنید." };
  if (
    (hub.locale && hub.path.length === 1) ||
    (candidate.locale && candidate.path.length === 1)
  )
    return none;
  if (archiveMismatch(hub.type, candidate.type))
    return {
      score: 0,
      reason: "نوع صفحه با این دسته‌بندی هم‌خوانی ندارد.",
      review: true,
    };
  if (hub.utility || candidate.utility)
    return {
      score: 0,
      reason: "صفحهٔ ورود، حساب یا پرداخت برای گروه محتوایی پیشنهاد نمی‌شود",
    };
  return scorePillar(pillar, page, hub, candidate);
}
function scorePillar(
  pillar: DiscoveredClusterPage,
  page: DiscoveredClusterPage,
  hub: ReturnType<typeof description>,
  candidate: ReturnType<typeof description>,
) {
  const none = { score: 0, reason: "ارتباط نیازمند بررسی دستی" };
  const samePeriod =
    pillar.gsc &&
    page.gsc &&
    pillar.gsc.start === page.gsc.start &&
    pillar.gsc.end === page.gsc.end;
  const sharedQuery = samePeriod
    ? [...candidate.queries.keys()].find((q) => q && hub.queries.has(q))
    : undefined;
  const sharedTarget =
    sharedQuery &&
    [hub.cleanTitle, candidate.cleanTitle].find(
      (title) => hub.queries.has(title) && candidate.queries.has(title),
    );
  if (hub.title.size && hub.cleanTitle === candidate.cleanTitle)
    return {
      score: 0,
      review: true,
      reason: "نیازمند بررسی هم‌پوشانی · عنوان موضوعی دو صفحه یکسان است",
    };
  if (
    sharedTarget &&
    hub.title.size &&
    hub.intent &&
    hub.intent === candidate.intent &&
    candidate.title.size === hub.title.size &&
    [...hub.title].every((term) => candidate.title.has(term))
  ) {
    return {
      score: 0,
      review: true,
      reason: `نیازمند بررسی هم‌پوشانی · هدف احتمالی مشابه و عبارت مشترک «${hub.queries.get(sharedTarget)}» در سرچ کنسول`,
    };
  }
  const note = sharedQuery
    ? ` · عبارت مشترک در سرچ کنسول «${candidate.queries.get(sharedQuery)}»؛ هدف دو صفحه را بررسی کنید`
    : "";
  if (page.categoryUrls?.includes(pillar.url))
    return { score: 100, reason: "عضو دسته‌بندی" + note };
  if (page.parentUrl === pillar.url)
    return { score: 95, reason: "زیر‌دستهٔ ثبت‌شده" + note };
  if (isArchive(candidate.type)) return none;
  if (
    candidate.slug.size &&
    candidate.path.length < hub.path.length &&
    candidate.path.every((part, i) => part === hub.path[i])
  )
    return none;
  const nested =
    hub.slug.size > 0 &&
    hub.path.length < candidate.path.length &&
    hub.path.every((part, i) => part === candidate.path[i]);
  if (
    nested &&
    ![...hub.slug].every(
      (word) => weakTerms.has(word) || languagePath.test(word),
    )
  )
    return { score: 85, reason: "نشانی صفحه زیر مسیر پیلار قرار دارد" + note };
  return scoreTerms(hub, candidate, note, none);
}
function scoreTerms(
  hub: ReturnType<typeof description>,
  candidate: ReturnType<typeof description>,
  note: string,
  none: { score: number; reason: string },
) {
  const titles = commonTerms(hub.title, candidate.title);
  const slugs = commonTerms(hub.slug, candidate.slug);
  const cross = [
    ...commonTerms(hub.title, candidate.slug),
    ...commonTerms(hub.slug, candidate.title),
  ];
  const terms = new Set([...titles, ...slugs, ...cross]);
  // A distinct long-tail query can connect an opaque URL to its hub. A shared head query alone cannot.
  const subtopic = candidate.queryTopics.find(({ key: query, tokens }) => {
    if (!hub.title.size || !query || hub.queries.has(query)) return false;
    return (
      tokens.size > hub.title.size &&
      [...hub.title].every((term) => tokens.has(term)) &&
      [...candidate.title].some(
        (term) => !hub.title.has(term) && tokens.has(term),
      )
    );
  });
  if (subtopic)
    return {
      score: 82,
      reason:
        `عبارت ثبت‌شدهٔ «${subtopic.label}» موضوع پیلار و زیرموضوع این صفحه را پوشش می‌دهد` +
        note,
    };
  // One shared modifier between two multi-term subjects is weak evidence.
  if (
    terms.size &&
    [...terms].every((term) => weakTerms.has(term) || languagePath.test(term))
  )
    return {
      score: 0,
      reason: "فقط ناحیهٔ جغرافیایی یا واژه‌های عمومی مشترک‌اند.",
    };
  if (terms.size === 1 && hub.title.size > 1 && candidate.title.size > 1)
    return {
      score: 0,
      reason: "فقط یک واژهٔ مشترک پیدا شد. ارتباط این دو صفحه را بررسی کنید.",
    };
  if (!terms.size)
    return note
      ? { score: 0, reason: "ارتباط موضوعی تأیید نشده است" + note }
      : none;
  const signals = [
    titles.length && "عنوان‌ها",
    slugs.length && "نشانی‌ها",
    cross.length && "عنوان و نشانی",
  ].filter(Boolean);
  return {
    score: Math.min(
      80,
      terms.size * 10 +
        (titles.length ? 6 : 0) +
        (slugs.length ? 4 : 0) +
        (cross.length ? 2 : 0),
    ),
    reason:
      `اشتراک در ${signals.join("، ")} · ${[...terms].slice(0, 4).join("، ")}` +
      note,
  };
}
export function clusterRelation(
  pillar: DiscoveredClusterPage,
  page: DiscoveredClusterPage,
) {
  return pillarMatch(pillar, page).reason;
}
export function clusterReviewReason(
  pillar: DiscoveredClusterPage,
  page: DiscoveredClusterPage,
) {
  const match = pillarMatch(pillar, page);
  return match.review ? match.reason : undefined;
}
export function suggestClusterPages(
  pillar: DiscoveredClusterPage,
  pages: DiscoveredClusterPage[],
) {
  return sort(
    pages
      .map((page) => ({ page, score: pillarMatch(pillar, page).score }))
      .filter((match) => match.score > 0),
    (a, b) => b.score - a.score,
  )
    .slice(0, 20)
    .map((match) => match.page);
}

/** Propose groups from site structure, titles and URL paths for editorial review. */
export function suggestContentClusters(pages: DiscoveredClusterPage[]) {
  const unique = new Map<string, DiscoveredClusterPage>();
  for (const page of pages) {
    const key = clusterLinkUrlKey(page.url);
    if (key && isEditorialPage(page.url) && !unique.has(key))
      unique.set(key, page);
  }
  pages = [...unique.values()];
  const categories = pages.filter((page) => isArchive(pageTypeOf(page)));
  const groups: ContentCluster[] = categories
    .map((pillar) => ({ pillar, pages: suggestClusterPages(pillar, pages) }))
    .filter((group) => group.pages.length > 0)
    .slice(0, 20);
  const assigned = new Set(
    groups.flatMap((group) => [
      group.pillar.url,
      ...group.pages.map((page) => page.url),
    ]),
  );
  let remaining = [
    ...new Map(
      pages
        .filter(
          (page) =>
            !isArchive(pageTypeOf(page)) &&
            (page.kind !== "navigation" || pageTypeOf(page) !== "unknown") &&
            !assigned.has(page.url),
        )
        .map((page) => [page.url, page]),
    ).values(),
  ];
  while (remaining.length > 1 && groups.length < 20) {
    let best: ContentCluster | null = null;
    for (const pillar of remaining) {
      // Detail pages may support a hub, but do not turn one SKU or project into a topic hub.
      if (["product", "portfolio"].includes(pageTypeOf(pillar))) continue;
      const related = suggestClusterPages(pillar, remaining);
      if (
        related.length &&
        (!best ||
          related.length > best.pages.length ||
          (related.length === best.pages.length &&
            pillar.title.length < best.pillar.title.length))
      ) {
        best = { pillar, pages: related };
      }
    }
    if (!best) break;
    groups.push(best);
    const used = new Set([
      best.pillar.url,
      ...best.pages.map((page) => page.url),
    ]);
    remaining = remaining.filter((page) => !used.has(page.url));
  }
  return groups;
}
/** Title overlap is a suggestion, never SERP validation. */
export function clusterLinkTargets(cluster: ContentCluster, sourceUrl: string) {
  const sourceKey = clusterLinkUrlKey(sourceUrl);
  const pillarKey = clusterLinkUrlKey(cluster.pillar.url);
  if (!sourceKey || !pillarKey || !isEditorialPage(cluster.pillar.url))
    return [];
  const pages = clusterLinkSources(cluster)
    .slice(1)
    .filter(
      (page) =>
        isEditorialPage(page.url) &&
        sameSitePage(page.url, cluster.pillar.url) &&
        !differentLocales(cluster.pillar, page) &&
        !archiveMismatch(
          description(cluster.pillar).type,
          description(page).type,
        ),
    );
  if (sourceKey === pillarKey) return pages;
  const source = pages.find(
    (page) => clusterLinkUrlKey(page.url) === sourceKey,
  );
  if (!source) return [];
  const related = sort(
    pages
      .filter(
        (page) =>
          page !== source &&
          !clusterReviewReason(source, page) &&
          !differentLocales(source, page),
      )
      .map((page) => ({
        page,
        score: editorialOverlap(source.title, page.title, true),
      }))
      .filter(({ score }) => score > 0),
    (a, b) => b.score - a.score,
  )
    .slice(0, 2)
    .map(({ page }) => page);
  return [cluster.pillar, ...related];
}
