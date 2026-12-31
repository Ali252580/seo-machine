export const labels: Record<string, string> = {
  direct_speed: "زمان پاسخ سرور",
  pagespeed: "PageSpeed",
  speed: "سرعت سایت",
  admin_credit: "شارژ دستی",
  zarinpal: "شارژ زرین‌پال",
  nextpay: "شارژ نکست‌پی",
  usdt_trc20: "شارژ تتر",
  keyword_research: "تحقیق کلمات کلیدی",
  domain_overview: "بررسی دامنه",
  backlinks: "بک‌لینک",
  site_audit: "ممیزی سایت",
  rank_tracking: "ردیابی رتبه",
  agent: "عامل SAM",
  local_seo: "سئوی محلی",
  ai_citations: "حضور در هوش مصنوعی",
  ai_prompt_responses: "پاسخ هوش مصنوعی",
};
export function featureLabel(id: string) {
  return Object.hasOwn(labels, id) ? labels[id] : id;
}
export function reportFeature(row: { provider: string; feature: string }) {
  return row.provider === "pagespeed" || row.provider === "direct_speed"
    ? "speed"
    : row.feature;
}
export const deviceLabel = (device: string | null | undefined) =>
  device === "mobile" ? "موبایل" : device === "desktop" ? "دسکتاپ" : "";
