import {
  AUTUMN_SEO_DATA_CREDITS_PER_USD as units,
  AUTUMN_PAID_PLAN_ID,
} from "@/shared/billing";
import { formatPersianDate } from "@/shared/format";
import { walletLabel } from "@/shared/wallet";
export const usd = (value: number) =>
  `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 6 })}`;
export const date = (value: string | Date) =>
  formatPersianDate(value, { dateStyle: "medium" });
export function money(value: number, rate: number | null | undefined) {
  return rate ? walletLabel(value, rate) + " · " + usd(value) : usd(value);
}
export { featureLabel } from "@/shared/billingLabels";

export function paymentStatus(status: string) {
  return (
    (
      {
        pending: "در انتظار",
        verified: "تأیید شده، در انتظار شارژ",
        credited: "واریزشده",
        failed: "ناموفق",
      } as Record<string, string>
    )[status] ?? status
  );
}

export function creditLabel(amountUsd: number, exists = true) {
  return exists
    ? Math.round(amountUsd * units).toLocaleString("fa-IR") + " اعتبار"
    : "کیف پول ثبت نشده";
}
export function planLabel(id: string | null) {
  if (id === "wallet") return "پرداخت از کیف پول";
  if (id === AUTUMN_PAID_PLAN_ID) return "اشتراک پایه";
  return id || "بدون طرح ثبت‌شده";
}
