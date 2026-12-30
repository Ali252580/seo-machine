import { useMutation } from "@tanstack/react-query";
import { previewMarketCheck } from "@/serverFunctions/automation";
import type { MarketCheck } from "@/shared/automaticSkills";
import { ExternalUrlCell } from "@/client/components/table/url";
import { getStandardErrorMessage } from "@/client/lib/error-messages";

export function MarketCheckPanel({
  projectId,
  skill,
  updatedAt,
  saved,
  canManage,
}: {
  projectId: string;
  skill: "local-seo" | "link-prospecting";
  updatedAt: string;
  saved?: MarketCheck;
  canManage: boolean;
}) {
  const check = useMutation({
    mutationFn: () =>
      previewMarketCheck({ data: { projectId, skill, updatedAt } }),
  });
  const result = check.data ?? saved;
  const local = skill === "local-seo";
  const title = local ? "اولویت اصلاحات محلی" : "شرایط پذیرش و هزینه";
  return (
    <section className="rounded-xl border border-base-300 p-3 text-sm leading-7">
      {local && (
        <div className="mb-3">
          <div className="flex flex-wrap gap-2">
            <a
              className="btn btn-sm btn-outline min-h-11"
              href="#local-onpage"
              onClick={(e) => {
                e.preventDefault();
                e.currentTarget
                  .closest("section")
                  ?.querySelector("h3")
                  ?.scrollIntoView({ block: "nearest" });
              }}
            >
              داخل سایت
            </a>
            <a
              className="btn btn-sm btn-outline min-h-11"
              href="#search-console-actions"
              onClick={(e) => e.currentTarget.closest("dialog")?.close()}
            >
              جست‌وجوی طبیعی
            </a>
            <details>
              <summary className="btn btn-sm btn-outline min-h-11">
                نقشه و نمایهٔ گوگل
              </summary>
              <p>
                سنجش نقشه برای ایران در این برنامه در دسترس نیست. برای سایر
                کشورها هم محل و نمایه باید تأیید شوند. محدودهٔ خدمت را با نشانی
                فیزیکی یکی نگیرید. اطلاعات تماس و نشانی را فقط پس از تأیید وارد
                کنید.
              </p>
            </details>
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-2 items-center justify-between">
        <h3 className="font-bold">{title}</h3>
        {canManage && (
          <button
            className="btn btn-sm btn-outline"
            disabled={check.isPending}
            onClick={() => check.mutate()}
          >
            {check.isPending ? "در حال خواندن صفحات…" : "بررسی رایگان صفحات"}
          </button>
        )}
      </div>
      {check.error && (
        <p role="alert">{getStandardErrorMessage(check.error)}</p>
      )}
      {check.data === null && (
        <p role="alert">
          {saved
            ? "صفحات زنده در دسترس نبودند. اولویت‌ها بر اساس گزارش ذخیره‌شده نمایش داده می‌شوند."
            : "صفحات این گزارش قابل بررسی نبودند. گزارش ذخیره‌شده تغییری نکرد."}
        </p>
      )}
      {result && (
        <div className="mt-2">
          <p role="status" className="text-xs leading-6">
            {check.data ? "بررسی زنده · " : "نتیجهٔ زمان اجرا · "}
            {result.note}
          </p>
          <ol className="divide-y divide-base-300">
            {result.items.map(({ title: label, detail, sources }, index) => (
              <li className="py-2" key={label + sources[0]}>
                <p className="font-semibold">
                  {local && (index + 1).toLocaleString("fa") + "٫ "}
                  <bdi>{label}</bdi>
                </p>
                <p>{detail}</p>
                <div className="flex flex-wrap gap-x-4 text-xs leading-6">
                  {sources.map((url, i) => (
                    <ExternalUrlCell
                      key={url}
                      value={url}
                      label={
                        local
                          ? undefined
                          : i === 0
                            ? "صفحهٔ پیشنهادی"
                            : "منبع شرایط · " +
                              new URL(url).hostname.replace(/^www\./, "")
                      }
                    />
                  ))}
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
      {canManage && !saved && (
        <p className="text-xs leading-6 mt-1">
          فقط صفحات گزارش خوانده می‌شوند. اعتبار مصرف نمی‌شود و گزارش ذخیره‌شده
          تغییر نمی‌کند.
        </p>
      )}
    </section>
  );
}
