import { normalizeTopicText } from "./contentClusters";
import { sort } from "remeda";
import type { QueryPair } from "./queryInsights";

export type Opportunity = QueryPair & {
  score: number;
  reason: string;
  baseline: number | null;
  shared: boolean;
};
export function actionFor(row: QueryPair & Partial<Opportunity>) {
  if (row.impressions < 10)
    return {
      label: "فقط پایش",
      advice:
        "کمتر از ۱۰ نمایش ثبت شده است. پیش از تغییر صفحه، دادهٔ بیشتری جمع کنید.",
    };
  if (row.position < 4)
    return {
      label: "حفاظت از صفحه",
      advice:
        "جایگاه صفحه بالاست. تغییرات را محدود نگه دارید و نتیجه را پس از اجرا بسنجید.",
    };
  if (row.shared)
    return {
      label: "بررسی هم‌پوشانی صفحات",
      advice:
        "این عبارت برای چند صفحه نمایش گرفته است. پیش از ساخت صفحه، هدف جست‌وجو و صفحهٔ مناسب را مقایسه کنید.",
    };
  if (row.position > 10)
    return {
      label: "ورود به ۱۰ نتیجهٔ اول",
      advice:
        "برای «" +
        row.query +
        "» یک بخش با پاسخ مستقیم به نیاز کاربر بنویسید و از دو صفحهٔ مرتبط به این بخش لینک بدهید.",
    };
  if (row.clicks / row.impressions <= (row.baseline ?? 0.02))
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

export type Preset = "standard" | "small" | "protect" | "lowCtr" | "near";
export function quickWins(
  pairs: QueryPair[],
  minimum: number,
  preset: Preset = "standard",
  brands: string[] = [],
) {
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
  const ranked = scorePairs(
    valid.filter((r) => r.position > 0),
    brands,
  );
  const selected = ranked.filter((r) => {
    if (r.impressions < minimum || r.position <= 0 || r.clicks >= r.impressions)
      return false;
    if (preset === "protect") return r.position < 4;
    if (preset === "small") return r.position >= 4 && r.position <= 20;
    if (preset === "near") return r.position > 10 && r.position <= 20;
    if (preset === "lowCtr")
      return (
        r.position >= 4 &&
        r.position <= 10 &&
        r.clicks / r.impressions <= (r.baseline ?? 0.02)
      );
    return r.position >= 4 && r.position <= 15;
  });
  const rows = sort(
    selected,
    (a, b) =>
      b.score - a.score ||
      a.position - b.position ||
      b.impressions - a.impressions,
  );
  return { count: valid.length, rows };
}

// Inputs come from one property, time window, country and device filter.
function scorePairs(pairs: QueryPair[], brands: string[]): Opportunity[] {
  const groups = new Map<
      string,
      { n: number; views: number; clicks: number }
    >(),
    pages = new Map<string, Set<string>>();
  const tagged = pairs.map((r) => {
    const q = normalizeTopicText(r.query),
      set = pages.get(q) ?? new Set<string>();
    set.add(r.page);
    pages.set(q, set);
    const brand = brands.length
      ? brands.some((w) => (" " + q + " ").includes(" " + w + " "))
        ? "برند"
        : "غیربرند"
      : "همهٔ عبارت‌ها";
    const intent = /قیمت|خرید|هزینه|سفارش|نصب|تعمیر/u.test(q)
      ? "خدمات و خرید"
      : /چیست|چگونه|آموزش/u.test(q)
        ? "آموزشی"
        : "سایر";
    const band =
      r.position < 4
        ? "۱–۳"
        : r.position < 7
          ? "۴–۶"
          : r.position <= 10
            ? "۷–۱۰"
            : "بیش از ۱۰";
    const group = [brand, intent, "جایگاه " + band].join(" · "),
      g = groups.get(group) ?? { n: 0, views: 0, clicks: 0 };
    g.n++;
    g.views += r.impressions;
    g.clicks += r.clicks;
    groups.set(group, g);
    return { r, q, g, group };
  });
  return tagged.map(({ r, q, g, group }) => {
    const views = g.views - r.impressions,
      baseline =
        views >= 300 && g.n >= 4 ? (g.clicks - r.clicks) / views : null;
    const gap =
      baseline === null ? 0 : Math.max(0, baseline - r.clicks / r.impressions);
    const confidence =
      baseline === null || r.impressions < 50
        ? "کم"
        : r.impressions >= 300
          ? "بالا"
          : "متوسط";
    const score = Math.round(
      ((Math.log1p(r.impressions - r.clicks) * 100) / (1 + r.position / 10)) *
        (1 + Math.min(1, gap * 10)),
    );
    return {
      ...r,
      score,
      baseline,
      shared: (pages.get(q)?.size ?? 0) > 1,
      reason:
        group +
        " · اطمینان " +
        confidence +
        " · " +
        (baseline === null
          ? "نمونهٔ مشابه کافی نیست"
          : "نرخ کلیک گروه مقایسه " +
            (100 * baseline).toLocaleString("fa", {
              maximumFractionDigits: 2,
            }) +
            "٪"),
    };
  });
}
