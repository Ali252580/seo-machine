import { staffRoles } from "@/shared/adminActions";
import { z } from "zod";
const states: Record<string, string> = {
  ...staffRoles,
  default: "تنظیمات پیش‌فرض",
  auto: "نرخ خودکار",
  unlimited: "بدون سقف",
  rejected: "رد شد",
  waiting: "در انتظار مشتری",
  failed: "ناموفق",
  assigned: "واگذارشده",
  resolved: "بررسی شد",
  snooze: "یادآوری فردا",
  open: "باز",
  guest: "مهمان",
  active: "نشست فعال",
  signed_out: "خارج شد",
  requested: "درخواست درون‌برنامه‌ای",
  revoked: "لغو شد",
  none: "بدون دسترسی",
  admin: "مدیر سازمان",
  member: "عضو",
  owner: staffRoles.owner,
  pending: "در انتظار",
  queued: "درخواست ثبت شد",
  new: "جدید",
  removed: "حذف عضویت",
  declined: "رد شد",
  canceled: "لغو شد",
  on: "فعال",
  off: "غیرفعال",
};

export const quotaAction = (action: string) =>
  action === "speed-quota" || action === "speed:quota";
const amount = z.number().int().nonnegative();
const quota = z.object({ psiMinute: amount, project: amount, psi: amount });
const fa = (n: number) => n.toLocaleString("fa-IR");
const sep = " · ";
export function eventValue(action: string, value: string) {
  if (action.startsWith("visibility:"))
    return value === "none" ? "—" : "ثبت شد";
  if (Object.hasOwn(states, value)) return states[value];
  if (quotaAction(action)) {
    try {
      const { psiMinute, project, psi } = quota.parse(JSON.parse(value));
      return [
        "کل سامانه در دقیقه " + fa(psiMinute) + " درخواست",
        "هر پروژه در روز " + fa(project) + " درخواست",
        "کل سامانه در روز " + fa(psi) + " درخواست",
      ].join(sep);
    } catch {
      return "جزئیات سهمیه در دسترس نیست";
    }
  }
  if (action === "skill") {
    if (value === "active unchanged") return "نسخهٔ فعال بدون تغییر";
    const [op, id] = value.split(" ");
    return (
      (op === "draft"
        ? "پیش‌نویس"
        : op === "publish"
          ? "فعال‌سازی"
          : op === "rollback"
            ? "بازگردانی"
            : "نسخهٔ قبلی") +
      " " +
      (id ?? value).slice(-8)
    );
  }
  if (/^\d+$/.test(value)) {
    if (action === "rate") return fa(Number(value)) + " ریال";
    if (
      action.startsWith("limit:") ||
      [
        "credit",
        "credit_request",
        "reversal",
        "reversal_request",
        "dual_approval",
      ].includes(action)
    )
      return fa(Number(value)) + " اعتبار";
  }
  return value.trim().startsWith("{") || value.trim().startsWith("[")
    ? "جزئیات این تغییر قابل نمایش نیست"
    : value;
}
export function HistoryChange({
  action,
  before,
  after,
  duration,
}: {
  action: string;
  before: string;
  after: string;
  duration: string | null;
}) {
  if (action.startsWith("visibility:")) return <p>معرفی سایت به هوش مصنوعی</p>;
  if (!quotaAction(action))
    return (
      <div>
        از <bdi>{before}</bdi> به <bdi>{after}</bdi>{" "}
        <span className="text-info">{duration}</span>
      </div>
    );
  return (
    <div className="grid gap-2 sm:grid-cols-2 md:col-span-2">
      {[
        ["قبل", before],
        ["بعد", after],
      ].map(([title, value]) => (
        <div className="rounded-lg bg-base-200 px-3 py-2" key={title}>
          <strong className="text-xs">{title}</strong>
          {value.split(sep).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      ))}
    </div>
  );
}
