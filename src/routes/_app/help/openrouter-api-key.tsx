import { WorkspaceTitle } from "@/client/components/WorkspaceTitle";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/help/openrouter-api-key")({
  component: AssistantHelp,
});

function AssistantHelp() {
  return (
    <main dir="rtl" className="overflow-auto px-4 py-6 pb-24 md:px-6 md:pb-8">
      <section className="mx-auto max-w-3xl space-y-4">
        <div className="space-y-3 text-sm leading-7">
          <WorkspaceTitle kind="help" title="راه‌اندازی دستیار سئو" />
          <p className="rounded-xl bg-base-200 p-4">
            مدیر سامانه اتصال دستیار را روی سرور تنظیم می‌کند. برای استفاده از
            دستیار در پروژه نیازی به وارد کردن کلید ندارید.
          </p>
          <p>
            اگر دستیار در دسترس نیست، نام پروژه و زمان بروز خطا را به مدیر
            سامانه اطلاع دهید. کلید دسترسی را در گفتگو یا پیام پشتیبانی نفرستید.
          </p>
          <a className="btn btn-primary min-h-11" href="/support">
            تماس با پشتیبانی
          </a>
        </div>
      </section>
    </main>
  );
}
