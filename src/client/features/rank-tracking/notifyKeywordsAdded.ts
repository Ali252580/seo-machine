import { toast } from "sonner";

export function notifyKeywordsAdded(result: { added: number }) {
  if (!result.added) {
    toast.info("کلمهٔ تازه‌ای اضافه نشد.");
    return;
  }
  toast.success(
    `${result.added.toLocaleString("fa-IR")} کلمه ذخیره شد. برای دریافت رتبه «بررسی رتبه‌ها» را بزنید.`,
  );
}
