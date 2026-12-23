import {
  clusterSearchTopic,
  isEditorialPage,
  normalizeTopicText,
  sameSitePage,
  sameTopicTitle,
} from "@/shared/contentClusters";
import { z } from "zod";
type Page = { url: string; title?: string | null };
const items = z.array(z.object({ url: z.string(), title: z.string() }));
const categories = z.array(z.object({ link: z.string(), name: z.string() }));

// Read public titles, never send a project's saved keywords to a search endpoint.
export async function publicTitles(domain: string): Promise<Page[]> {
  const { readPublicText } = await import("@/server/lib/scrape");
  const origin = new URL(domain.includes("://") ? domain : "https://" + domain)
    .origin;
  const rest = async (path: string) => {
    try {
      return JSON.parse(
        (await readPublicText(origin + "/wp-json/wp/v2/" + path)) ?? "null",
      ) as unknown;
    } catch {
      return null;
    }
  };
  const list = async (kind: string, page: number) => {
    const result = items.safeParse(
      await rest(
        "search?subtype=" +
          kind +
          "&per_page=100&_fields=title,url&page=" +
          page,
      ),
    );
    return result.success ? result.data : [];
  };
  const [first, staticPages, terms] = await Promise.all([
    list("post", 1),
    list("page", 1),
    rest("categories?per_page=100&_fields=link,name"),
  ]);
  const more =
    first.length === 100
      ? await Promise.all([2, 3, 4, 5].map((n) => list("post", n)))
      : [];
  const archives = categories.safeParse(terms);
  return [
    ...first,
    ...more.flat(),
    ...staticPages,
    ...(archives.success
      ? archives.data.map((t) => ({ url: t.link, title: t.name }))
      : []),
  ].filter((p) => sameSitePage(p.url, domain));
}

const cities = new Set(
  "تهران کرج مشهد شیراز اصفهان تبریز رشت قم اهواز ساری یزد کرمان قزوین اردبیل ارومیه همدان زنجان".split(
    " ",
  ),
);
function tokens(text: string) {
  return [
    ...new Set(
      text
        .replace(/نمونه (کارهای|کارها|کار|پروژه های|پروژه)/gu, "تصاویر")
        .split(" ")
        .filter((t) => t && !["در", "و", "های", "برای"].includes(t))
        .map((t) =>
          ["عکس", "تصویر", "گالری"].includes(t)
            ? "تصاویر"
            : t === "هزینه"
              ? "قیمت"
              : t,
        ),
    ),
  ];
}
export function pageMatcher(domain: string, pages: Page[]) {
  const inventory = pages.flatMap((p) => {
    if (
      !sameSitePage(p.url, domain) ||
      !isEditorialPage(p.url) ||
      /\/(tag|author|page)\//i.test(p.url)
    )
      return [];
    return [
      ...new Set([
        p.title?.replace(/&#\d+;/g, " ").split(/[|»｜]/u)[0],
        clusterSearchTopic(p.url),
      ]),
    ].flatMap((label) => {
      const text = normalizeTopicText(label ?? "");
      return text ? [{ url: p.url, text, words: tokens(text) }] : [];
    });
  });
  return (keyword: string) => {
    const key = normalizeTopicText(keyword);
    const query = tokens(key);
    const core = query.filter((t) => !cities.has(t));
    let best: { url: string; score: number; related: boolean } | undefined;
    for (const p of inventory) {
      const exact = p.text === key;
      const direct = exact || sameTopicTitle(key, p.text);
      const related =
        !direct &&
        core.length >= 2 &&
        core.every((t) => p.words.includes(t)) &&
        !p.words.some((t) => cities.has(t) && !query.includes(t)) &&
        (query.every((t) => p.words.includes(t)) ||
          core.some((t) => ["قیمت", "تصاویر"].includes(t)));
      if (!direct && !related) continue;
      const score =
        (exact ? 100 : direct ? 70 : 40) +
        query.filter((t) => p.words.includes(t)).length * 3 -
        p.words.length;
      if (!best || score > best.score) best = { url: p.url, score, related };
    }
    return best;
  };
}
