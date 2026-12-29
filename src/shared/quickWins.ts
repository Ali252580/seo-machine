import { sort } from "remeda";
import type { QueryPair } from "./queryInsights";

export function actionFor(row: QueryPair) {
  if (row.position > 10)
    return {
      label: "ورود به ۱۰ نتیجهٔ اول",
      advice:
        "برای «" +
        row.query +
        "» یک بخش با پاسخ مستقیم به نیاز کاربر بنویسید و از دو صفحهٔ مرتبط به این بخش لینک بدهید.",
    };
  if (row.clicks / row.impressions <= 0.02)
    return {
      label: "بهبود نرخ کلیک",
      advice:
        "عنوان و توضیح نتیجه را بررسی کنید. پاسخ یا مزیت مشخصی برای «" +
        row.query +
        "» در ابتدای عنوان بیاورید و مطمئن شوید صفحه همان وعده را برآورده می‌کند.",
    };
  return {
    label: "نزدیک‌تر به سه نتیجهٔ اول",
    advice:
      "پاسخ به «" +
      row.query +
      "» را در ابتدای صفحه کامل کنید. یک مثال یا مقایسهٔ واقعی اضافه کنید و از صفحهٔ اصلی خوشه به آن لینک بدهید.",
  };
}

export function quickWins(pairs: QueryPair[], minimum: number) {
  const seen = new Set<string>();
  const valid = pairs.filter((r) => {
    if (
      !r.query.trim() ||
      !/^https?:\/\//i.test(r.page) ||
      !URL.canParse(r.page) ||
      !Number.isFinite(r.position) ||
      !Number.isFinite(r.impressions) ||
      !Number.isFinite(r.clicks) ||
      r.clicks < 0 ||
      r.impressions <= 0 ||
      r.clicks > r.impressions
    )
      return false;
    const key = JSON.stringify([r.query, r.page]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const selected = valid.filter(
    (r) =>
      r.position >= 4 &&
      r.position <= 15 &&
      r.impressions >= minimum &&
      r.clicks < r.impressions,
  );
  const rows = sort(
    selected,
    (a, b) =>
      b.impressions - b.clicks - (a.impressions - a.clicks) ||
      a.position - b.position ||
      b.impressions - a.impressions,
  );
  return { count: valid.length, rows };
}
