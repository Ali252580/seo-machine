import {
  archiveMismatch,
  isArchive,
  pageTypeOf,
  pageTypeSchema,
} from "./clusterPageType";
import { z } from "zod";
import { sort } from "remeda";

const pillarTopicsSchema = z
  .array(z.string().trim().min(1).max(100))
  .max(50)
  .optional();
export const clusterPageSchema = z.object({
  bodyWords: z.number().int().nonnegative().optional(),
  bodyTerms: z.array(z.string().max(48)).max(160).optional(),
  bodyKind: z.enum(["text", "visual", "thin"]).optional(),
  pageType: pageTypeSchema.optional(),
  url: z.string().url().max(1000),
  title: z.string().min(1).max(180),
});
export const contentClustersSchema = z
  .array(
    z.object({
      pillar: clusterPageSchema.extend({ pillarTopics: pillarTopicsSchema }),
      pages: z.array(clusterPageSchema).max(20),
      planned: z.array(z.string().trim().min(2).max(100)).max(20).optional(),
    }),
  )
  .max(20);
export type ContentCluster = z.infer<typeof contentClustersSchema>[number];
const discoverySource = z.enum([
  "gsc",
  "sitemap",
  "home",
  "wordpress",
  "navigation",
  "category",
  "file",
]);
export const discoveryLabels: Record<
  z.infer<typeof discoverySource>,
  string
> = {
  gsc: "سرچ کنسول",
  sitemap: "نقشهٔ سایت",
  home: "صفحهٔ شروع سایت",
  wordpress: "وردپرس",
  navigation: "منوی سایت",
  category: "دسته‌بندی سایت",
  file: "فایل واردشده",
};
export const discoveredClusterPageSchema = clusterPageSchema.extend({
  pillarTopics: pillarTopicsSchema,
  canonicalUrl: z.string().url().max(1000).optional(),
  sources: z.array(discoverySource).optional(),
  gsc: z
    .object({
      terms: z.array(z.string()).max(500),
      start: z.string(),
      end: z.string(),
    })
    .optional(),
  kind: z.enum(["category", "navigation", "article"]).optional(),
  categoryLevel: z.enum(["root", "child"]).optional(),
  parentUrl: z.string().url().optional(),
  categoryUrls: z.array(z.string().url()).optional(),
});
export type DiscoveredClusterPage = z.infer<typeof discoveredClusterPageSchema>;

export function mergeDiscoveredPages(pages: DiscoveredClusterPage[]) {
  const merged = new Map<string, DiscoveredClusterPage>();
  for (const page of pages) {
    const previous = merged.get(page.url);
    merged.set(page.url, {
      ...previous,
      ...page,
      ...(page.pageType || previous?.pageType
        ? { pageType: page.pageType ?? previous?.pageType }
        : {}),
      ...(previous?.sources || page.sources
        ? {
            sources: [
              ...new Set([
                ...(previous?.sources ?? []),
                ...(page.sources ?? []),
              ]),
            ],
          }
        : {}),
      kind:
        previous?.kind === "category"
          ? "category"
          : previous?.kind === "article" && page.kind === "navigation"
            ? "article"
            : (page.kind ?? previous?.kind),
      ...(previous?.categoryUrls?.length || page.categoryUrls?.length
        ? {
            categoryUrls: [
              ...new Set([
                ...(previous?.categoryUrls ?? []),
                ...(page.categoryUrls ?? []),
              ]),
            ],
          }
        : {}),
    });
  }
  return [...merged.values()];
}

export function clusterSearchTopic(input: string): string {
  const value = input.trim();
  if (!/^https?:\/\//i.test(value)) return value;
  try {
    const url = new URL(value);
    const slug = url.pathname.split("/").filter(Boolean).at(-1) ?? "";
    return decodeURIComponent(slug).replace(/[-_]+/g, " ").trim();
  } catch {
    return value;
  }
}

export function sameSitePage(raw: string, domain: string): boolean {
  try {
    const url = new URL(raw);
    const site = new URL(domain.includes("://") ? domain : `https://${domain}`);
    return (
      ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      url.hostname.replace(/^www\./, "") === site.hostname.replace(/^www\./, "")
    );
  } catch {
    return false;
  }
}

// Ignore CMS internals in automatic content planning without removing stored data.
export function isEditorialPage(raw: string) {
  try {
    const url = new URL(raw);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password)
      return false;
    const path = decodeURI(url.pathname);
    if (
      /(?:^|\/)(?:fusion_tb_category|fusion_tb_section|fusion_template|element_category|elementor_library|wp-json|wp-admin|wp-login\.php|wp-includes|wp-content\/(?:themes|plugins)|xmlrpc\.php)(?:\/|$)/i.test(
        path,
      )
    )
      return false;
    if (/\/(?:feed|checkout|cart|my-account|login)(?:-\d+)?\/?$/i.test(path))
      return false;
    return (
      !url.searchParams.has("elementor-preview") &&
      !url.searchParams.has("add-to-cart") &&
      url.searchParams.get("preview") !== "true"
    );
  } catch {
    return false;
  }
}

export function matchesClusterPage(
  page: DiscoveredClusterPage,
  search: string,
) {
  const raw = search.trim().toLowerCase();
  if (!raw || page.url.toLowerCase().includes(raw)) return true;
  const term = normalizeTopicText(raw);
  if (!term) return false;
  return [
    page.title,
    clusterSearchTopic(page.url),
    ...(page.gsc?.terms ?? []),
  ].some((value) => normalizeTopicText(value).includes(term));
}

const titleStopWords = new Set(
  "برای درباره راهنمای مقاله بهترین چیست چگونه های است با از در به و the and for with guide how".split(
    " ",
  ),
);
export function normalizeTopicText(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/<[^>]*>/g, " ")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\p{M}\u0640]/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function sameTopicTitle(keyword: string, label: string) {
  const target = normalizeTopicText(keyword);
  const value = normalizeTopicText(label);
  if (!target || !value) return false;
  if (` ${value} `.includes(` ${target} `)) return true;
  const targetTerms = new Set(
    target.split(" ").filter((word) => !titleStopWords.has(word)),
  );
  const pageTerms = new Set(
    value.split(" ").filter((word) => !titleStopWords.has(word)),
  );
  // Sharing the head term (e.g. «روف گاردن») still allows distinct questions
  // about cost and irrigation. Reordered modifiers can describe the same intent.
  return (
    targetTerms.size >= 2 &&
    [...targetTerms].every((word) => pageTerms.has(word))
  );
}
const words = (title: string) =>
  new Set(
    title
      .replace(/<[^>]*>/g, " ")
      .replace(/[ي]/g, "ی")
      .replace(/ك/g, "ک")
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((word) => word.length > 2 && !titleStopWords.has(word)),
  );
// shortcut: title words only; use content evidence when semantic relevance is required.
export function titleOverlap(left: string, right: string) {
  const terms = words(left);
  return [...words(right)].filter((word) => terms.has(word)).length;
}
export function clusterLinkUrlKey(
  value: string,
  base?: string,
): string | undefined {
  try {
    const url = new URL(value, base);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password)
      return undefined;
    for (const name of Array.from(url.searchParams.keys())) {
      if (/^(utm_|gclid$|fbclid$|msclkid$)/i.test(name))
        url.searchParams.delete(name);
    }
    return `${url.host.replace(/^www\./, "")}${decodeURI(url.pathname.replace(/%[\da-f]{2}/gi, (escape) => escape.toUpperCase())).replace(/\/+$/, "")}${url.search}`;
  } catch {
    return undefined;
  }
}

export function clusterLinkSources(cluster: ContentCluster) {
  const seen = new Set<string>();
  return [cluster.pillar, ...cluster.pages].filter((page) => {
    const key = clusterLinkUrlKey(page.url);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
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

// Navigation folders, publishing boilerplate and dates are not topic evidence.
const ignoredTerms = new Set([
  ...titleStopWords,
  ..."blog blogs post posts page pages index html htm php archive archives category categories tag tags product products services article articles guide how with your from راهنما راهنمای آموزش معرفی مقالات وبلاگ اخبار نوشته صفحه صفحات دسته بندی خدمات محصولات قیمت خرید هزینه بهترین روش جامع کامل طراحی".split(
    " ",
  ),
]);
function topicTerms(value: string) {
  return new Set(
    normalizeTopicText(value)
      .replace(/(?:^| )نشتی(?= |$)/g, " نشت")
      .replace(/(?:^| )(لوله|سیم|کابل) کشی(?= |$)/g, " $1کشی")
      .split(" ")
      .filter(
        (word) =>
          word.length >= 2 &&
          !ignoredTerms.has(word) &&
          !/^\p{N}+$/u.test(word),
      ),
  );
}
// Service areas and site-wide titles are not evidence of a shared subject.
const weakTerms = new Set(
  "تهران غرب شرق شمال جنوب مرکز منطقه مناطق محل محله شهر استان ایران فوری شبانه روزی تخصصی شرکت سایت رسمی آنلاین خدمات سرویس تعمیر تعمیرات نصب هزینه قیمت خرید سفارش فروش انواع جدید tehran iran north south east west services service local company best online".split(
    " ",
  ),
);

function editorialTerms(text: string) {
  const clean = text.split(/[|»«]|\s+[–—]\s+/)[0];
  return new Set([...topicTerms(clean)].filter((word) => !weakTerms.has(word)));
}

// Siblings already share an editor-approved parent. Outside the group, one
// surviving word must cover the entire subject on at least one side.
export function editorialOverlap(
  left: string,
  right: string,
  siblings = false,
) {
  const a = editorialTerms(left),
    b = editorialTerms(right);
  const hits = [...a].filter((word) => b.has(word)).length;
  if (hits === 1 && !siblings && Math.min(a.size, b.size) > 1) return 0;
  return hits;
}

// These are title cues, not a measured Google intent classification.
export function estimatedPageIntent(title: string) {
  const clean = normalizeTopicText(title.split(/[|»«]/)[0]);
  const cues = [
    ["تراکنشی", /(?:^| )(?:خرید|سفارش|رزرو|buy|order|book)(?: |$)/u],
    [
      "مقایسه‌ای",
      /(?:^| )(?:مقایسه|بهترین|بررسی|جایگزین|compare|comparison|best|review|vs)(?: |$)/u,
    ],
    [
      "آموزشی",
      /(?:^| )(?:راهنما|راهنمای|آموزش|نحوه|چگونه|چیست|چطور|guide|how|tutorial)(?: |$)/u,
    ],
  ] as const;
  const matches = cues.filter(([, expression]) => expression.test(clean));
  return matches.length === 1 ? matches[0][0] : undefined;
}
const languagePath =
  /^(?:fa|en|ar|fr|tr|de|es|ru|zh|it|pt|ur)(?:[-_][a-z]{2})?$/;
function differentLocales(
  left: DiscoveredClusterPage,
  right: DiscoveredClusterPage,
) {
  const a = description(left).locale,
    b = description(right).locale;
  return !!a && !!b && a !== b;
}
function describePage(page: DiscoveredClusterPage) {
  const cleanTitle = normalizeTopicText(page.title.split(/[|»«]/)[0]);
  const title = topicTerms(cleanTitle);
  const url = new URL(page.url);
  const path = url.pathname
    .split("/")
    .filter(Boolean)
    .map((part) => {
      try {
        return decodeURIComponent(part).normalize("NFKC").toLowerCase();
      } catch {
        return part;
      }
    });
  const slug = topicTerms(path.at(-1) ?? "");
  const queries = new Map(
    (page.gsc?.terms ?? []).map((term) => [normalizeTopicText(term), term]),
  );
  const queryTopics = [...queries].map(([key, label]) => ({
    key,
    label,
    tokens: topicTerms(key),
  }));
  return {
    title,
    cleanTitle,
    type: pageTypeOf(page),
    intent: estimatedPageIntent(page.title),
    utility:
      !isEditorialPage(page.url) ||
      /^(?:ورود|ورود به حساب کاربری|حساب کاربری|سبد خرید|تسویه حساب|login|sign in|checkout|cart)$/.test(
        cleanTitle,
      ) ||
      /^(?:wp-login\.php|login|checkout|cart|my-account)$/.test(
        path.at(-1) ?? "",
      ),
    locale: languagePath.test(path[0] ?? "")
      ? path[0].split(/[-_]/)[0]
      : undefined,
    queries,
    queryTopics,
    path,
    slug,
    host: url.hostname.replace(/^www\./, ""),
    identity: clusterLinkUrlKey(page.url) ?? page.url,
  };
}
const descriptions = new WeakMap<
  DiscoveredClusterPage,
  ReturnType<typeof describePage>
>();
function description(page: DiscoveredClusterPage) {
  let value = descriptions.get(page);
  if (!value) {
    value = describePage(page);
    descriptions.set(page, value);
  }
  return value;
}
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
