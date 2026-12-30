import {
  clusterSearchTopic,
  isEditorialPage,
  normalizeTopicText,
  sameSitePage,
  sameTopicTitle,
} from "@/shared/contentClusters";
type Page = { url: string; title?: string | null };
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
  return (
    keyword: string,
    onMatch?: (url: string, score: number, focused: boolean) => void,
  ) => {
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
        (!query.some((t) => cities.has(t)) ||
          !p.words.some((t) => cities.has(t) && !query.includes(t))) &&
        (query.every((t) => p.words.includes(t)) ||
          core.some((t) => ["قیمت", "تصاویر"].includes(t)));
      if (!direct && !related) continue;
      const score =
        (exact ? 100 : direct ? 70 : 40) +
        query.filter((t) => p.words.includes(t)).length * 3 -
        p.words.length;
      onMatch?.(p.url, score, exact || p.text.startsWith(key + " در "));
      if (!best || score > best.score) best = { url: p.url, score, related };
    }
    return best;
  };
}
