import { toast } from "sonner";

export function notifyKeywordsAdded(result: {
  added: number;
  checkTriggered: boolean;
  checkIssue: string | null;
}) {
  if (!result.added) {
    toast.info("کلمهٔ تازه‌ای اضافه نشد. فهرست کلمات ردیاب را بررسی کنید.");
    return;
  }
  const saved = `${result.added.toLocaleString("fa-IR")} کلمه برای ردیابی ذخیره شد.`;
  if (result.checkTriggered)
    toast.success(saved, { description: "اولین بررسی رتبه آغاز شد." });
  else
    toast.warning(saved, {
      description: result.checkIssue ?? "برای دریافت رتبه، بررسی را شروع کنید.",
      duration: 9000,
    });
}
