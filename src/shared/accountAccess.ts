export const featureLabels = {
  "quick-wins": "فرصت‌های رشد سریع",
  "search-performance": "تحلیل سرچ کنسول",
  "rank-tracking": "ردیابی رتبه",
  keywords: "تحقیق کلمات کلیدی",
  saved: "کلمات ذخیره‌شده",
  clusters: "نقشهٔ پیلار و کلاستر",
  content: "مقالات و صفحات خدمات",
  audit: "ممیزی سایت",
  domain: "نمای کلی دامنه",
  backlinks: "بک‌لینک‌ها",
  reports: "گزارش‌ها",
  "ai-visibility": "معرفی سایت به هوش مصنوعی",
  "brand-lookup": "بررسی برند",
  "prompt-explorer": "کاوش پرامپت",
  sam: "دستیار سئو",
  recommendations: "خودکارسازی سئو",
  context: "شناخت‌نامهٔ پروژه",
  ai: "مهارت‌های هوشمند",
} as const;
export type Feature = keyof typeof featureLabels;
export type Scope = Feature | "account";
export function isFeature(s: string): s is Feature {
  return Object.hasOwn(featureLabels, s);
}
function routeFeature(path: string) {
  const key = path.split("/").filter(Boolean);
  const slug = key[0] === "p" ? key[2] : key[0] === "ai" ? "ai" : undefined;
  return slug && isFeature(slug) ? slug : undefined;
}
export function allowedPath(path: string, blocked: readonly string[]) {
  if (/^\/p\/[^/]+\/speed(?:[/?#]|$)/.test(path))
    return !blocked.some((key) =>
      ["account", "audit", "recommendations"].includes(key),
    );
  const feature = routeFeature(path);
  return (
    !blocked.includes("account") && (!feature || !blocked.includes(feature))
  );
}
