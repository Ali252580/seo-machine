import { PageName } from "@/client/components/table/PageName";
import { ExternalUrlCell } from "@/client/components/table/url";
import { useMutation } from "@tanstack/react-query";
import { previewClustering } from "@/serverFunctions/automation";
import { getStandardErrorMessage } from "@/client/lib/error-messages";

export function ClusteringPreview({ projectId }: { projectId: string }) {
  const preview = useMutation({
    mutationFn: () => previewClustering({ data: { projectId } }),
  });
  return (
    <div className="mb-3 text-sm leading-7">
      <button
        className="btn btn-sm btn-outline h-auto min-h-11 whitespace-normal py-2 max-w-full"
        disabled={preview.isPending}
        onClick={() => preview.mutate()}
      >
        {preview.isPending
          ? "در حال دریافت…"
          : "پیش‌نمایش رایگان گروه‌بندی بر اساس صفحه"}
      </button>
      {preview.error && (
        <p role="alert">{getStandardErrorMessage(preview.error)}</p>
      )}
      {preview.data && (
        <div className="mt-2 rounded-xl bg-base-200 p-3">
          <p role="status">
            {preview.data.note} عبارت‌های متمایز ·{" "}
            {preview.data.queryCount.toLocaleString("fa")} · تعداد صفحات در
            نمونه · {preview.data.pages.length.toLocaleString("fa")} · کلمات
            ذخیره‌شده در ورودی · {preview.data.savedCount.toLocaleString("fa")}
          </p>
          <p>
            عبارت‌ها بر اساس نشانی صفحه کنار هم قرار گرفته‌اند. مدل اجرا نشده و
            نقشهٔ پروژه تغییر نکرده است.
          </p>
          <details>
            <summary className="cursor-pointer py-2">
              جزئیات عبارت‌ها و دلیل کنارگذاری
            </summary>
            <p>
              چند مقصد برای یک عبارت به بررسی قصد جست‌وجو نیاز دارد. این نشانه
              به‌تنهایی رقابت داخلی را ثابت نمی‌کند.
            </p>
            {preview.data.mapping?.map((r) => (
              <p key={r.id} className="[overflow-wrap:anywhere]">
                {r.id.toLocaleString("fa")} · {r.query} · {r.intent} ·{" "}
                {r.reason === "brand"
                  ? "برند"
                  : r.reason === "duplicate"
                    ? "تکراری"
                    : r.reason === "invalid"
                      ? "نامعتبر"
                      : r.multi
                        ? "چند مقصد"
                        : "قابل بررسی"}{" "}
                · <PageName url={r.url} />
              </p>
            ))}
          </details>
          {preview.data.pages.map(({ url, terms }) => (
            <details
              key={url}
              className="border-t border-base-300 py-1 [overflow-wrap:anywhere]"
            >
              <summary className="cursor-pointer">
                <PageName url={url} /> · {terms.length.toLocaleString("fa")}{" "}
                عبارت
              </summary>
              <ExternalUrlCell value={url} />
              <p>{terms.join("، ")}</p>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
