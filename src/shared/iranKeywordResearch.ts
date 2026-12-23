import { sort } from "remeda";
import type { KeywordResearchRow } from "@/types/keywords";

// Compare spelling variants without changing the displayed or exported query.
export function phraseKey(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) & 15))
    .replace(/[\u064B-\u065F\u0670\u0640\u200e\u200f]/g, "")
    .replace(/[\s\u200b-\u200d]+/g, " ")
    .trim();
}

function words(value: string): string[] {
  return phraseKey(value).match(/[\p{L}\p{N}]+/gu) ?? [];
}
const stopWords = new Set([
  "در",
  "به",
  "از",
  "و",
  "با",
  "برای",
  "را",
  "یا",
  "the",
  "of",
  "in",
  "for",
  "and",
]);
export function matchesIranTopic(seed: string, phrase: string) {
  const wanted = words(seed).filter((x) => !stopWords.has(x));
  const terms = words(phrase);
  if (!wanted.length) return phraseKey(seed) === phraseKey(phrase);
  if (wanted.every((x) => terms.includes(x))) return true;
  // Accept a joined spelling only as a whole sequence, never a substring.
  const key = wanted.join("");
  for (let i = 0; i < terms.length; i++) {
    let group = "";
    for (let j = i; j < terms.length && group.length < key.length; j++) {
      group += terms[j];
      if (group === key) return true;
    }
  }
  return false;
}

export const question = (s: string) =>
  /[؟?]|(?:^| )(?:چگونه|چطور|چیست|چیه|چرا|کدام|کجا|چه|چند|چقدر|آیا|کیست|یعنی چی|how|what|where|why|which)(?: |$)/u.test(
    phraseKey(s),
  );
export const commercial = (s: string) =>
  /(?:^| )(?:خرید|قیمت|هزینه|تعرفه|ارزان|سفارش|فروش|بهترین|مقایسه|اجرت|متری چند|رزرو|buy|cost|price|best)(?: |$)/u.test(
    phraseKey(s),
  );
export function iranIntent(s: string): KeywordResearchRow["intent"] {
  const term = phraseKey(s);
  if (/(?:^| )(?:خرید|رزرو|سفارش|دانلود|buy|order)(?: |$)/u.test(term))
    return "transactional";
  if (commercial(term)) return "commercial";
  if (
    question(term) ||
    /(?:^| )(?:عکس|تصویر|تصاویر|نمونه|ایده|زیباترین|مزایا|معایب|آموزش|راهنما|راهنمای|نحوه|روش|مراحل|معنی|انواع)(?: |$)/u.test(
      term,
    )
  )
    return "informational";
  if (/(?:^| )(?:اجرای|طراحی|پیمانکار|مجری|شرکت)(?: |$)/u.test(term))
    return "commercial";
  return "unknown";
}

export const iranFilters = {
  all: "همه",
  suggest: "پیشنهادهای گوگل",
  related: "جست‌وجوهای مرتبط",
  site: "دیده‌شده در سایت",
  near: "میانگین رتبهٔ ۴ تا ۲۰",
  questions: "پرسش‌ها",
  commercial: "خرید و قیمت",
  confirmed: "چندمنبعی",
};
export type IranFilter = keyof typeof iranFilters;
export function inIranGroup(row: KeywordResearchRow, group: IranFilter) {
  switch (group) {
    case "all":
      return true;
    case "suggest":
      return !!row.fromGoogleSuggest;
    case "related":
      return !!row.fromGoogleRelated;
    case "site":
      return !!row.siteStats;
    case "near":
      return (
        !!row.siteStats &&
        row.siteStats.position >= 4 &&
        row.siteStats.position <= 20
      );
    case "questions":
      return question(row.keyword);
    case "commercial":
      return commercial(row.keyword);
    case "confirmed":
      return (
        [
          row.fromGoogleSuggest,
          row.fromGoogleRelated,
          row.fromGoogleAds,
          row.siteStats,
        ].filter(Boolean).length > 1
      );
  }
}
export function ideaSources(row: KeywordResearchRow) {
  return (
    [
      row.siteStats && "سرچ کنسول",
      row.fromGoogleRelated && "جست‌وجوی مرتبط گوگل",
      row.fromGoogleSuggest && "پیشنهاد گوگل",
      row.fromGoogleAds && "گوگل ادز",
    ]
      .filter(Boolean)
      .join(" + ") || "عبارت ورودی"
  );
}
const genericModifiers = new Set(
  "یک یا چه چند چقدر چرا چیست چیه کدام چگونه بهترین قیمت هزینه خرید فروش آموزش های ها این به تا روی می است شود برای آیا".split(
    " ",
  ),
);
export function frequentTopics(seed: string, rows: KeywordResearchRow[]) {
  const ignored = new Set([...words(seed), ...stopWords, ...genericModifiers]);
  const counts = new Map<string, number>();
  for (const row of rows) {
    for (const term of new Set(words(row.keyword))) {
      if (term.length < 2 || ignored.has(term) || /^\d+$/.test(term)) continue;
      counts.set(term, (counts.get(term) ?? 0) + 1);
    }
  }
  return sort(
    [...counts].filter(([, n]) => n >= 2 && n < rows.length),
    (a, b) => b[1] - a[1],
  ).slice(0, 12);
}
export function matchesSubtopic(keyword: string, topic: string) {
  if (!topic) return true;
  const exclude = topic.startsWith("-");
  return words(keyword).includes(exclude ? topic.slice(1) : topic) !== exclude;
}
