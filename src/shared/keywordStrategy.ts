import { sort } from "remeda";
import type { KeywordResearchRow } from "@/types/keywords";
import { phraseKey, matchesIranTopic, iranIntent } from "./iranKeywordResearch";

export const goals = {
  growth: "رشد ورودی",
  sales: "جذب مشتری",
  coverage: "تکمیل پوشش موضوع",
};
export type Goal = keyof typeof goals;
export const formats = {
  guide: "راهنمای جامع",
  article: "مقاله",
  service: "صفحهٔ خدمات",
  product: "محصول یا دسته‌بندی",
  gallery: "نمونه‌کار و تصاویر",
  comparison: "مقایسه و هزینه",
};
export function formatFor(phrase: string): keyof typeof formats {
  const key = phraseKey(phrase);
  if (/(?:نمونه کار|نمونه|عکس|تصاویر|گالری|photos|examples)/u.test(key))
    return "gallery";
  if (
    /(?:قیمت|هزینه|تعرفه|مقایسه|تفاوت|بهترین|price|cost|best|compare)/u.test(
      key,
    )
  )
    return "comparison";
  if (
    /(?:آموزش|راهنما|چگونه|چیست|چیه|نحوه|مراحل|معایب|مزایا|how to|what is)/u.test(
      key,
    )
  )
    return "article";
  if (
    /(?:خدمات|تعمیر|نصاب|نصب|مجری|اجرا|رزرو|مشاوره|service|repair)/u.test(key)
  )
    return "service";
  if (/(?:خرید|فروش|سفارش|محصول|buy|shop)/u.test(key)) return "product";
  return "article";
}
export type PlanTerm = {
  id: string;
  keyword: string;
  searchVolume?: number | null;
};
export function topicKey(phrase: string) {
  return phraseKey(phrase)
    .replace(/[؟?!.،]/gu, "")
    .trim()
    .replace(/(?:^| )(?:یعنی چی|چیست|چیه|به چه معناست)$/u, "")
    .replace(/^(?:معنی|تعریف|what is) /u, "")
    .replace(/(?:^| )(?:هزینه|قیمت|تعرفه|اجرت)(?= |$)/gu, " قیمت ")
    .replace(/(?:^| )(?:تصاویر|عکس|عکسهای|عکس های)(?= |$)/gu, " عکس ")
    .trim()
    .split(/\s+/)
    .filter((w) => !["و", "را", "برای", "در", "از", "the", "for"].includes(w))
    .join(" ");
}

function family(phrase: string) {
  const key = topicKey(phrase);
  const compact = key.replace(
    /(?<=\p{Script=Arabic}) (?=\p{Script=Arabic})/gu,
    "",
  );
  const modifier = ["قیمت", "عکس"].find((w) => key.split(" ").includes(w));
  if (!modifier) return compact;
  return modifier + "|" + compact.replace(modifier, "").trim();
}

export function suggestPillar<T extends PlanTerm>(terms: T[]) {
  // A broad phrase shared by the set is a stronger parent than a popular long-tail variant.
  const choices = terms.map((term) => ({
    term,
    coverage: terms.filter((t) => matchesIranTopic(term.keyword, t.keyword))
      .length,
  }));
  return sort(
    choices,
    (a, b) =>
      b.coverage - a.coverage ||
      a.term.keyword.length - b.term.keyword.length ||
      (b.term.searchVolume ?? 0) - (a.term.searchVolume ?? 0),
  )[0]?.term;
}

export function topicCore(value: string) {
  const key = topicKey(value);
  const core = key
    .split(" ")
    .filter(
      (word) =>
        ![
          "مزایا",
          "معایب",
          "قیمت",
          "آموزش",
          "عکس",
          "راهنمای",
          "نحوه",
          "مراحل",
          "چیست",
          "چگونه",
          "انواع",
          "بهترین",
          "خرید",
          "اجرای",
          "اجرا",
          "خدمات",
          "هزینه",
          "روش",
          "طراحی",
          "نمونه",
        ].includes(word),
    )
    .join(" ");
  return core || key;
}
export function groupKeywords(terms: PlanTerm[], pillar: PlanTerm) {
  const anchors = new Map([[family(pillar.keyword), pillar.id]]);
  const mapping: Record<string, string> = { [pillar.id]: pillar.id };
  for (const term of terms) {
    if (term.id === pillar.id) continue;
    const key = family(term.keyword);
    const primary = anchors.get(key);
    if (primary) {
      mapping[term.id] = primary;
      continue;
    }
    if (!matchesIranTopic(topicCore(pillar.keyword), term.keyword)) {
      mapping[term.id] = "";
      continue;
    }
    anchors.set(key, term.id);
    mapping[term.id] = term.id;
  }
  return mapping;
}

function researchSignal(row: KeywordResearchRow, goal: Goal) {
  const s = row.siteStats;
  const near =
    !!s && s.position >= 4 && s.position <= 20 && s.impressions >= 30;
  const sales =
    ["transactional", "commercial"].includes(row.intent) ||
    ["transactional", "commercial"].includes(iranIntent(row.keyword)) ||
    formatFor(row.keyword) === "service";
  const sources =
    Number(!!row.fromGoogleRelated) +
    Number(!!row.fromGoogleSuggest) +
    Number(!!row.fromGoogleAds) +
    Number(!!s);
  const score =
    (near ? (goal === "growth" ? 10 : 3) : 0) +
    (sales && goal === "sales" ? 10 : 0) +
    (goal === "coverage" && !s ? 5 : 0) +
    sources +
    (row.searchVolume ? 1 : 0);
  const reason = near
    ? "فرصت بهبود رتبه"
    : sales
      ? "قصد خرید یا بررسی خدمات"
      : s
        ? "نمایش در سرچ کنسول"
        : row.fromGoogleRelated
          ? "جست‌وجوی مرتبط گوگل"
          : row.fromGoogleSuggest
            ? "پیشنهاد گوگل"
            : row.searchVolume != null
              ? "دارای برآورد حجم"
              : "نیازمند بررسی";
  return { score, reason };
}

export function researchShortlist(
  rows: KeywordResearchRow[],
  seed: string,
  goal: Goal,
) {
  const seen = new Set([family(seed)]);
  const list = sort(
    rows
      .filter(
        (row) => matchesIranTopic(seed, row.keyword) || row.fromGoogleRelated,
      )
      .map((row) => ({ row, ...researchSignal(row, goal) })),
    (a, b) =>
      b.score - a.score ||
      (b.row.siteStats?.impressions ?? 0) -
        (a.row.siteStats?.impressions ?? 0) ||
      (b.row.searchVolume ?? 0) - (a.row.searchVolume ?? 0) ||
      (a.row.keywordDifficulty ?? 101) - (b.row.keywordDifficulty ?? 101),
  );
  const picks: typeof list = [],
    rest: typeof list = [];
  const formatsSeen = new Set<string>();
  for (const entry of list) {
    const key = family(entry.row.keyword);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const type = formatFor(entry.row.keyword);
    if (goal === "coverage" && formatsSeen.has(type)) rest.push(entry);
    else picks.push(entry);
    formatsSeen.add(type);
  }
  return [...picks, ...rest].slice(0, 8);
}
