import { ExternalUrlCell } from "@/client/components/table/url";
import type { AuditResultsData } from "./types";
const n = (x: number) => x.toLocaleString("fa");
export function AuditRepairs({ data }: { data: AuditResultsData }) {
  const { broken, pending, discovered, skipped } = data.coverage;
  return (
    <div className="space-y-2 text-sm leading-7">
      {pending !== null && discovered !== null && skipped !== null ? (
        <p>
          {n(discovered)} نشانی کشف‌شده · {n(pending)} در صف بررسی‌نشده ·{" "}
          {n(skipped)} کنارگذاشته‌شده طبق robots.txt
        </p>
      ) : (
        <p>تعداد نشانی‌های باقی‌مانده در این خزش ثبت نشده است.</p>
      )}
      {broken.length > 0 && (
        <details className="border border-base-300 rounded-xl p-3">
          <summary className="cursor-pointer">
            اصلاح ۴۰۴ · {n(broken.length)} مقصد ·{" "}
            {n(
              new Set(broken.flatMap((b) => b.sources.map((s) => s.url))).size,
            )}{" "}
            صفحهٔ لینک‌دهندهٔ شناسایی‌شده
          </summary>
          {broken.map((b) => (
            <div key={b.url} className="py-2 border-t border-base-300">
              <ExternalUrlCell value={b.url} />
              <p>
                {b.sitemap
                  ? "در نقشهٔ سایت دیده شد. نشانی را اصلاح یا حذف کنید."
                  : "حضور در نقشهٔ سایت تأیید نشده است."}
              </p>
              {!b.sources.length ? (
                <p>مبدأ لینک در دادهٔ این خزش پیدا نشد.</p>
              ) : (
                <>
                  <p>
                    لینک این صفحات را به مقصد مرتبط و سالم تغییر دهید و خزش را
                    تکرار کنید.
                  </p>
                  {b.sources.map((src) => (
                    <div key={src.url}>
                      <ExternalUrlCell value={src.url} /> ·{" "}
                      {src.anchor || "متن لینک ثبت نشده"}{" "}
                      {src.nofollow === null
                        ? ""
                        : src.nofollow
                          ? "nofollow"
                          : "follow"}
                    </div>
                  ))}
                </>
              )}
            </div>
          ))}
        </details>
      )}
    </div>
  );
}
