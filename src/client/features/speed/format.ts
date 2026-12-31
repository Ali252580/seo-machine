import type { readSpeed, SpeedOp } from "@/serverFunctions/speed";
import { formatPersianDate } from "@/shared/format";
import type { Device, Phase, Issue } from "@/shared/speed/model";
import { errors } from "@/shared/speed/model";
export type Report = Awaited<ReturnType<typeof readSpeed>>;
export type Send = (command: SpeedOp) => void;
export type View = { projectId: string; r: Report; send: Send; busy: boolean };
export const fa = (n: number) =>
  n.toLocaleString("fa-IR", { maximumFractionDigits: 4 });
export const when = (t?: string | number | null) =>
  t
    ? formatPersianDate(t, { dateStyle: "medium", timeStyle: "short" })
    : "ثبت نشده";
export const short = (t?: string | null) =>
  t
    ? formatPersianDate(t, { day: "numeric", month: "short", year: "numeric" })
    : "—";
export const deviceName = (d: Device) => (d === "mobile" ? "موبایل" : "دسکتاپ");
export const value = (m: string, n: number | null | undefined) =>
  n == null
    ? "—"
    : m === "cls" || m === "score"
      ? fa(n)
      : m === "inp" || m === "tbt"
        ? fa(n) + " میلی‌ثانیه"
        : fa(n / 1000) + " ثانیه";
export const hint: Record<string, string> = {
  lcp: "زمان نمایش محتوای اصلی",
  fcp: "نمایش اولین محتوا",
  tbt: "زمان مسدود بودن رشتهٔ اصلی",
  cls: "جابه‌جایی چیدمان",
  si: "شاخص سرعت",
  inp: "تأخیر پاسخ به تعامل",
  score: "امتیاز عملکرد",
};
export const phaseText: Record<Phase, string> = {
  queued: "در صف",
  running: "در حال بررسی",
  failed: "ناموفق",
  partial: "ناقص",
  complete: "کامل",
  cancelled: "لغو شده",
};
export const explain = (issue: Issue) =>
  errors[issue.code] +
  (issue.retry ? " · زمان مجاز بعدی " + when(issue.retry) : "");
export function address(url: string) {
  try {
    return decodeURI(url).replace(/^https?:\/\//, "");
  } catch {
    return url;
  }
}
