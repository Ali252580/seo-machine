import { formatPersianDate } from "@/shared/format";
import { walletLabel } from "@/shared/wallet";
export const usd = (value: number) =>
  `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 6 })}`;
export const date = (value: string | Date) =>
  formatPersianDate(value, { dateStyle: "medium" });
export function money(value: number, rate: number | null | undefined) {
  return rate ? walletLabel(value, rate) + " · " + usd(value) : usd(value);
}
export function featureLabel(id: string) {
  return (
    (
      {
        direct_speed: "سرعت سایت",
        pagespeed: "سرعت صفحه",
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
      } as Record<string, string>
    )[id] ?? id
  );
}
