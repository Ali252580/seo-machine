import { AUTUMN_SEO_DATA_CREDITS_PER_USD } from "./billing";
export type RateSource =
  | "manual"
  | "environment"
  | "nobitex"
  | "wallex"
  | "unavailable";
export const rateLabels: Record<RateSource, string> = {
  manual: "نرخ تعیین‌شده توسط مدیر",
  environment: "نرخ تنظیمات سرور",
  nobitex: "نرخ تتر نوبیتکس",
  wallex: "نرخ تتر والکس",
  unavailable: "نرخ تبدیل در دسترس نیست",
};
export function walletLabel(usd: number, rate: number | null | undefined) {
  return rate
    ? Math.round(usd * rate).toLocaleString("fa-IR") + " ریال"
    : Math.round(usd * AUTUMN_SEO_DATA_CREDITS_PER_USD).toLocaleString(
        "fa-IR",
      ) + " اعتبار";
}
export function normalizeAmount(value: string) {
  const text = value
    .trim()
    .replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) % 16))
    .replace("٫", ".");
  if (!/^(?:[0-9]+|[0-9]{1,3}(?:[٬,][0-9]{3})+)(?:\.[0-9]{1,3})?$/.test(text))
    return NaN;
  return Number(text.replace(/[٬,]/g, ""));
}
export function creditAmount(
  amount: number,
  currency: "IRR" | "USD",
  rate: number | null | undefined,
) {
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000_000)
    return null;
  if (currency === "IRR" && (!Number.isSafeInteger(amount) || !rate))
    return null;
  const credits = Math.round(
    (currency === "IRR" ? amount / rate! : amount) *
      AUTUMN_SEO_DATA_CREDITS_PER_USD,
  );
  return credits >= 1 && credits <= 10_000_000 ? credits : null;
}
