import { z } from "zod";
export const reasonSchema = z
  .string()
  .trim()
  .min(3)
  .max(240)
  .refine(
    (s) =>
      !/(?:bearer\s+|sk-[\w-]{12,}|(?:password|token|secret|api[_-]?key)\s*[:=])/i.test(
        s,
      ),
  );
export const staffRoles = {
  user: "کاربر عادی",
  support: "پشتیبان",
  finance: "مسئول مالی",
  owner: "مدیر پلتفرم",
} as const;
export type AdminRole = keyof typeof staffRoles;
export function canCredit(role: AdminRole) {
  return role === "owner" || role === "finance";
}
export function usageIdentity(id: string, email?: string) {
  if (id === "system")
    return {
      actorType: "system" as const,
      userEmail: "سیستم · اجرای زمان‌بندی‌شده",
    };
  return email
    ? { actorType: "user" as const, userEmail: email }
    : { actorType: "unknown" as const, userEmail: "حساب نامشخص یا حذف‌شده" };
}
