import { WorkspaceTitle } from "@/client/components/WorkspaceTitle";
import { copyTextToClipboard } from "@/client/lib/clipboard";
import { createFileRoute } from "@tanstack/react-router";
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

const SUPPORT_EMAIL =
  import.meta.env.VITE_SUPPORT_EMAIL || "seomachine@info.ir";
const DISCORD_URL = "https://discord.gg/c9uGs3cFXr";
const GITHUB_URL = "https://github.com/every-app/open-seo";

export const Route = createFileRoute("/_app/support")({
  component: SupportPage,
});

function SupportPage() {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!(await copyTextToClipboard(SUPPORT_EMAIL))) {
      toast.error("کپی انجام نشد. نشانی را انتخاب و کپی کنید.");
      return;
    }
    toast.success("نشانی ایمیل کپی شد");
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <main dir="rtl" className="h-full overflow-auto px-4 py-4 pb-24 md:pb-8">
      <div className="mx-auto max-w-2xl space-y-4">
        <WorkspaceTitle kind="support" title="پشتیبانی و بازخورد" />
        <section className="rounded-2xl border border-base-300 bg-base-100 p-4 space-y-3">
          <h2 className="font-bold">تماس با پشتیبانی</h2>
          <p className="text-sm leading-7">
            نام پروژه، بخش و زمان خطا را بنویسید. رمز یا کلید دسترسی نفرستید.
          </p>
          <div className="flex items-center flex-wrap gap-2 rounded-xl bg-base-200/60 p-3">
            <a
              className="flex-1 min-w-0 wrap-anywhere text-primary text-sm font-medium hover:underline"
              href={"mailto:" + SUPPORT_EMAIL}
            >
              <bdi>{SUPPORT_EMAIL}</bdi>
            </a>
            <button
              className="btn btn-sm min-h-11"
              type="button"
              onClick={handleCopy}
            >
              {copied ? (
                <Check size={16} aria-hidden />
              ) : (
                <Copy size={16} aria-hidden />
              )}
              <span aria-live="polite">{copied ? "کپی شد" : "کپی ایمیل"}</span>
            </button>
          </div>
        </section>
        <section className="space-y-2 rounded-2xl border border-base-300 bg-base-100 p-4">
          <h2 className="text-sm font-bold">انجمن عمومی OpenSEO</h2>
          <p className="text-xs leading-6">
            برای پرسش‌های عمومی دربارهٔ نرم‌افزار پایه. اطلاعات پروژه و حساب خود
            را منتشر نکنید.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {[
              [DISCORD_URL, "گفت‌وگو در دیسکورد"],
              [GITHUB_URL + "/issues", "گزارش اشکال در گیت‌هاب"],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                target="_blank"
                rel="noreferrer"
                className="btn btn-outline min-h-11 text-sm"
              >
                {label}
                <span aria-hidden>↗</span>
              </a>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
