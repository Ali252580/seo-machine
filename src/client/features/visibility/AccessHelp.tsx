import { secondaryAction } from "./actions";
import { ExternalUrlCell } from "@/client/components/table/url";
import type { Report } from "@/server/features/visibility/audits";
import { useState } from "react";
export function AccessHelp({ report }: { report: Report }) {
  const [notice, setNotice] = useState("");
  const tip = report.suggestion;
  return (
    <details className="space-y-3 rounded-2xl border border-base-300 bg-base-100 p-4">
      <summary className="cursor-pointer font-semibold">
        راهنمای دسترسی و نقشهٔ سایت
      </summary>
      {tip ? (
        <div>
          <p>
            پیشنهاد برای {tip.agent} در robots.txt، بعد از خط {tip.line}
          </p>
          <pre dir="ltr">Allow: /$</pre>
          <p>
            در شبیه‌سازی، فقط صفحهٔ اصلی از مسدود به مجاز تغییر کرد.{" "}
            {report.urls.length - 1} مسیر دیگر نمونه بدون تغییر ماندند. قبل از
            انتشار دستی، عمومی بودن صفحه و نسخهٔ فعلی فایل را بررسی کنید.
          </p>
        </div>
      ) : (
        <p>
          پیشنهاد خودکار برای تغییر محدود صفحهٔ اصلی وجود ندارد. قواعد مشترک و
          آموزشی را تغییر ندهید.
        </p>
      )}
      <p>
        آدرس‌های دیده‌شده در خزش ممکن است معتبر نباشند. پس از بررسی، آدرس را در
        بخش Sitemaps سرچ کنسول یا Bing Webmaster Tools ثبت کنید. از این صفحه
        چیزی ارسال نمی‌شود.
      </p>
      {!report.sitemaps.length && <p>آدرسی در خزش ثبت نشده است.</p>}
      {report.sitemaps.map((url) => (
        <div key={url} className="break-all">
          <ExternalUrlCell value={url} />{" "}
          <button
            type="button"
            className={secondaryAction + " btn-sm ms-2"}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                setNotice("آدرس کپی شد");
              } catch {
                setNotice("آدرس را به‌صورت دستی کپی کنید");
              }
            }}
          >
            کپی آدرس
          </button>
        </div>
      ))}
      <span role="status">{notice}</span>
    </details>
  );
}
