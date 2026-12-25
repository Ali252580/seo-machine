import type { QuerySegment } from "@/types/schemas/search-performance";
import { sort } from "remeda";

// RE2's \b does not recognize Persian words. Match actual separators, including ZWNJ.
const question = String.raw`(^|[\s‌،؛:,.])(آیا|ايا|آيا|چرا|چه|چیه|چیست|چگونه|چطور|چقدر|چند|کدام|کجا|کی|چندمین|چندتا|چجوری|چی|کجاست|چيست|كدام|كجا|how|why|what|when|where|which|who|can|does|do|is|are)($|[\s‌،؛:,.؟?])|[؟?]$`;
export const queryPatterns: Record<QuerySegment, string | null> = {
  long: String.raw`^(\S+\s+){7,}\S+$`,
  question: "(?i)" + question,
  purchase: String.raw`(?i)(^|[\s‌،؛:,.])(قیمت|قيمت|هزینه|هزينه|تعرفه|خرید|فروش|ارزان|سفارش|استعلام|اجرت|price|cost|buy|pricing)($|[\s‌،؛:,.؟?])`,
  all: null,
};
const isQuestion = new RegExp(question, "iu");
export type QueryPair = {
  query: string;
  page: string;
  clicks: number;
  impressions: number;
  position: number;
};
export const opportunities = ["all", "low", "zero", "near"] as const;
export type Opportunity = (typeof opportunities)[number];

export function queryAdvice(row: QueryPair) {
  if (isQuestion.test(row.query))
    return "پاسخ کوتاه این پرسش را زیر یک تیتر روشن بنویسید و جزئیات را بعد از آن بیاورید.";
  if (row.position > 10 && row.position <= 20)
    return "بخش مرتبط با این عبارت را کامل‌تر کنید و از صفحات مرتبط به آن لینک بدهید.";
  if (row.position <= 10 && row.clicks / row.impressions <= 0.02)
    return "عنوان و توضیح صفحه را با خواستهٔ جست‌وجوگر مقایسه کنید. ببینید نتیجهٔ صفحه دقیقاً چه وعده‌ای می‌دهد.";
  return "بررسی کنید آیا کاربر در همین صفحه به پاسخ عبارت می‌رسد و کدام بخش نیاز به توضیح بیشتری دارد.";
}
export function summarizeQueries(
  pairs: QueryPair[],
  mode: Opportunity,
  minimum: number,
  maximumCtr: number,
) {
  const seen = new Set<string>();
  const selected = pairs.filter((r) => {
    if (r.impressions <= 0 || r.impressions < minimum) return false;
    const id = JSON.stringify([r.query, r.page]);
    if (seen.has(id)) return false;
    seen.add(id);
    switch (mode) {
      case "low":
        return r.clicks * 100 <= maximumCtr * r.impressions;
      case "zero":
        return r.clicks === 0;
      case "near":
        return r.position > 10 && r.position <= 20;
      default:
        return true;
    }
  });
  const rows = sort(
    selected,
    (a, b) =>
      b.impressions - a.impressions ||
      a.clicks - b.clicks ||
      a.position - b.position,
  );
  let impressions = 0,
    clicks = 0;
  const terms = new Set<string>();
  for (const row of rows) {
    impressions += row.impressions;
    clicks += row.clicks;
    terms.add(row.query);
  }
  return {
    rows,
    queries: terms.size,
    impressions,
    clicks,
    ctr: impressions ? (100 * clicks) / impressions : 0,
  };
}
