import { WorkspaceTitle } from "@/client/components/WorkspaceTitle";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { isHostedClientAuthMode } from "@/lib/auth-mode";

const DATAFORSEO_API_ACCESS_URL = "https://app.dataforseo.com/api-access";

export const Route = createFileRoute("/_app/help/dataforseo-api-key")({
  beforeLoad: () => {
    if (isHostedClientAuthMode()) {
      throw redirect({ to: "/billing", replace: true });
    }
  },
  component: DataforseoApiKeyHelpPage,
});

function DataforseoApiKeyHelpPage() {
  return (
    <main dir="rtl" className="overflow-auto px-4 py-4 pb-24">
      <div className="mx-auto max-w-3xl space-y-4 text-sm leading-7 wrap-anywhere">
        <WorkspaceTitle
          kind="help"
          title="اتصال DataForSEO"
          detail="راهنمای مدیر سرور"
        />
        <section className="bg-base-100 rounded-xl border border-base-300 p-4 space-y-3">
          <h2 className="font-bold">۱. دریافت اطلاعات اتصال</h2>
          <a
            className="btn btn-primary min-h-11"
            href={DATAFORSEO_API_ACCESS_URL}
            target="_blank"
            rel="noreferrer"
          >
            باز کردن پنل API ↗
          </a>
          <p>
            نام کاربری و رمز API را به‌جای مقادیر نمونه در دستور زیر قرار دهید و
            در محیط امن اجرا کنید. خروجی را محرمانه نگه دارید.
          </p>
          <pre
            dir="ltr"
            className="whitespace-pre-wrap rounded-lg bg-base-200 p-3 text-xs"
          >
            <code>printf '%s' 'YOUR_LOGIN:YOUR_PASSWORD' | base64</code>
          </pre>
        </section>
        <section className="bg-base-100 rounded-xl border border-base-300 p-4 space-y-2">
          <h2 className="font-bold">۲. ذخیره روی سرور</h2>
          <p>
            خروجی را به‌عنوان مقدار محرمانهٔ <code>DATAFORSEO_API_KEY</code>{" "}
            ذخیره کنید.
          </p>
          <details>
            <summary className="min-h-11 cursor-pointer content-center font-semibold text-primary">
              تنظیم در Cloudflare Workers
            </summary>
            <p>
              در بخش Workers &amp; Pages سرویس خود را باز کنید و در Settings،
              قسمت Variables &amp; Secrets مقدار را به صورت Secret اضافه کنید.
              از ترمینال نیز می‌توانید دستور زیر را اجرا و خروجی مرحلهٔ قبل را
              وارد کنید.
            </p>
            <pre
              dir="ltr"
              className="whitespace-pre-wrap rounded-lg bg-base-200 p-3 text-xs"
            >
              <code>npx wrangler secret put DATAFORSEO_API_KEY</code>
            </pre>
          </details>
        </section>
      </div>
    </main>
  );
}
