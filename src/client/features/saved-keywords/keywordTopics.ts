import { phraseKey } from "@/shared/iranKeywordResearch";
import { sort } from "remeda";

type Term = {
  id: string;
  keyword: string;
  languageCode: string;
  locationCode: number;
};
const facets = [
  [
    "عکس و نمونه",
    "عکس تصاویر تصویر عکسها نمونه نمونه‌ها ایده مدل زیباترین گالری photo photos pictures images examples ideas",
  ],
  [
    "قیمت و هزینه",
    "قیمت هزینه تعرفه خرید فروش ارزان پرداخت قیمتهای price cost cheap buy",
  ],
  [
    "طراحی و اجرا",
    "طراحی اجرای اجرا نصب ساخت مجری پیاده سازی design installation build",
  ],
  [
    "راهنما و بررسی",
    "چیست چیه چگونه چطور مزایا معایب راهنما آموزش مقایسه انواع کاربرد تفاوت what how guide review vs",
  ],
] as const;
const modifiers = new Map<string, string>();
for (const [title, terms] of facets)
  for (const term of terms.split(" ")) modifiers.set(term, title);
const ignored = new Set(
  "و یا در به از برای که با تا روی چیست های ها ی بهترین جدید انواع خوب یک هم the is a an for to of on in near me and".split(
    " ",
  ),
);

function describe<T extends Term>(term: T) {
  const words = phraseKey(term.keyword).match(/[\p{L}\p{N}]+/gu) ?? [];
  const facet =
    facets.find(([title]) =>
      words.some((w) => modifiers.get(w) === title),
    )?.[0] ?? "سایر عبارت‌ها";
  const tokens = words.filter(
    (w) => !ignored.has(w) && !modifiers.has(w) && !/^\d+$/.test(w),
  );
  const candidates = new Set<string>();
  for (let i = 0; i < tokens.length; i++) {
    for (let size = 2; size <= Math.min(4, tokens.length - i); size++)
      candidates.add(tokens.slice(i, i + size).join(" "));
  }
  if (tokens.length === 1) candidates.add(tokens[0]);
  return { term, facet, candidates };
}

// Resolve overlaps by support, then specificity. Never cross a language or market.
function groupMarket<T extends Term>(rows: T[], market: string) {
  const terms = rows.map(describe);
  const counts = new Map<string, number>();
  for (const { candidates } of terms)
    for (const phrase of candidates)
      counts.set(phrase, (counts.get(phrase) ?? 0) + 1);
  const groups = new Map<string, typeof terms>();
  for (const item of terms) {
    let best = "",
      support = 1;
    for (const candidate of item.candidates) {
      const n = counts.get(candidate) ?? 0;
      if (
        n > support ||
        (n === support && n > 1 && candidate.length > best.length)
      ) {
        support = n;
        best = candidate;
      }
    }
    const bucket = groups.get(best) ?? [];
    bucket.push(item);
    groups.set(best, bucket);
  }
  const alone = groups.get("") ?? [];
  groups.delete("");
  for (const [key, items] of groups)
    if (items.length === 1) {
      alone.push(...items);
      groups.delete(key);
    }
  if (alone.length) groups.set("", alone);
  return [...groups].map(([topic, items]) => {
    const buckets = new Map<string, T[]>();
    for (const { term, facet } of items) {
      const name = topic && items.length >= 5 ? facet : "";
      const list = buckets.get(name) ?? [];
      list.push(term);
      buckets.set(name, list);
    }
    return {
      id: market + ":" + topic,
      title: topic || "عبارت‌های مستقل",
      market,
      independent: !topic,
      rows: items.map((x) => x.term),
      parts: [...buckets].map(([label, entries]) => ({
        label: buckets.size > 1 ? label : "",
        rows: entries,
      })),
    };
  });
}

export function keywordTopics<T extends Term>(rows: T[]) {
  const markets = new Map<string, T[]>();
  for (const row of rows) {
    const key = row.languageCode + " · " + row.locationCode;
    const list = markets.get(key) ?? [];
    list.push(row);
    markets.set(key, list);
  }
  return sort(
    [...markets].flatMap(([market, entries]) => groupMarket(entries, market)),
    (a, b) =>
      Number(a.independent) - Number(b.independent) ||
      b.rows.length - a.rows.length,
  );
}
