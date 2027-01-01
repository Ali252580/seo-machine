import {
  getErrorCode,
  getStandardErrorMessage,
} from "@/client/lib/error-messages";
import { isArticleNetworkError } from "./articleChatUtils";

const steps = [
  ["بررسی شواهد", "بررسی موضوع و صفحات مرتبط"],
  ["جست‌وجوی منابع وب", "جست‌وجوی منابع وب برای نگارش"],
  ["مطالعهٔ منابع", "خواندن صفحات مرجع و انتخاب گزیده‌های مرتبط"],
  ["طراحی مقاله", "تحلیل منابع و پیشنهاد ساختار مقاله"],
  ["ساخت نشست SAM", "آماده‌سازی نگارش با طرح تأییدشده"],
  [
    "نگارش با SAM",
    "نوشتن مقاله و لینک‌های داخلی، بازبینی با منابع و مقایسهٔ ویرایش‌ها",
  ],
];
const guidance: Record<string, string> = {
  INTERNAL_ERROR:
    "نگارش کامل نشد. کمی بعد دوباره تلاش کنید. اگر مشکل ادامه داشت، جزئیات را برای پشتیبانی بفرستید.",
  RATE_LIMITED:
    "تعداد درخواست‌ها به سقف مجاز رسیده است. کمی صبر کنید و دوباره تلاش کنید.",
  INSUFFICIENT_CREDITS:
    "موجودی اکانت این فضای کاری برای ادامه کافی نیست. پس از افزایش اعتبار دوباره تلاش کنید.",
  UPSTREAM_UNAVAILABLE:
    "سرویس نویسنده فعلاً پاسخ نمی‌دهد. کمی بعد دوباره تلاش کنید.",
  FORBIDDEN:
    "حساب شما اجازهٔ انجام این کار را ندارد. دسترسی پروژه را با مدیر بررسی کنید.",
  UNAUTHENTICATED: "نشست شما پایان یافته است. دوباره وارد حساب شوید.",
};

export function ArticleGenerationStatus({
  pending,
  preparing = false,
  success,
  error,
  stage,
  serpStep = false,
  referenceStep = false,
  research,
}: {
  pending: boolean;
  preparing?: boolean;
  success: boolean;
  error: Error | null;
  stage: string;
  serpStep?: boolean;
  referenceStep?: boolean;
  research?: {
    results: number;
    read: number;
    urls?: string[];
    domains: number;
    action: string;
  };
}) {
  const visibleSteps = steps.filter(
    ([key]) =>
      (!preparing || !["ساخت نشست SAM", "نگارش با SAM"].includes(key)) &&
      (preparing || key !== "طراحی مقاله") &&
      (serpStep || key !== "جست‌وجوی منابع وب") &&
      (referenceStep || (key !== "مطالعهٔ منابع" && key !== "طراحی مقاله")),
  );
  const outcomes = new Map<string, [string, boolean]>();
  if (research) {
    outcomes.set("جست‌وجوی منابع وب", [
      research.results
        ? `${research.results.toLocaleString("fa-IR")} نتیجهٔ جست‌وجو پیدا شد`
        : "جست‌وجوی وب نتیجهٔ قابل استفاده‌ای نداشت",
      research.results > 0,
    ]);
    outcomes.set("مطالعهٔ منابع", [
      research.read
        ? `متن ${research.read.toLocaleString("fa-IR")} منبع خوانده شد`
        : "متن قابل استفاده‌ای از منابع دریافت نشد",
      research.read > 0,
    ]);
  }
  const active = visibleSteps.findIndex(([key]) => key === stage);
  if (pending)
    return (
      <div
        role="status"
        aria-live="polite"
        className="rounded-lg border border-primary/25 bg-primary/5 p-4"
      >
        <p className="mb-3 flex items-center gap-2 text-sm font-medium">
          <span
            className="loading loading-spinner loading-sm"
            aria-hidden="true"
          />
          {preparing
            ? "طرح مقاله در حال آماده‌سازی است"
            : "مقاله در حال آماده‌سازی است"}
        </p>
        <ol className="list-none space-y-1 text-sm leading-6">
          {visibleSteps.map(([key, label], index) => (
            <li
              key={label}
              aria-current={index === active ? "step" : undefined}
              className={
                index === active
                  ? "font-semibold text-primary"
                  : "text-base-content/65"
              }
            >
              <span aria-hidden="true" className="inline-block w-5">
                {index < active
                  ? outcomes.get(key)?.[1] === false
                    ? "–"
                    : "✓"
                  : index === active
                    ? "●"
                    : "○"}
              </span>
              {index < active ? (outcomes.get(key)?.[0] ?? label) : label}
            </li>
          ))}
        </ol>
        {research && (
          <div className="mt-2 border-t border-primary/15 pt-2 text-xs leading-6">
            <p>
              {!referenceStep
                ? "مطالعهٔ منابع وب برای این نگارش خاموش است."
                : research.domains >= 2
                  ? `تیترهای ${research.domains.toLocaleString("fa-IR")} سایت برای یافتن الگوهای مشترک بررسی شد.`
                  : "تیترهای دو سایت برای مقایسه در دسترس نبود. نگارش بدون الگوی مشترک ادامه دارد."}
            </p>
            {research?.urls?.length ? (
              <div className="flex flex-wrap gap-x-3 text-sm">
                <span>منابع خوانده‌شده</span>
                {research.urls.map((url) => (
                  <a
                    key={url}
                    className="link link-primary break-all"
                    dir="ltr"
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {new URL(url).hostname.replace(/^www\./, "")}
                  </a>
                ))}
              </div>
            ) : null}
            <p>دعوت به اقدام پیشنهادی — {research.action}</p>
          </div>
        )}
        <p className="mt-3 text-xs leading-6">
          {preparing
            ? "پس از آماده شدن طرح می‌توانید آن را پیش از نگارش ویرایش کنید."
            : "این صفحه را باز نگه دارید. متن قبلی تا زمان دریافت مقاله حفظ می‌شود."}
        </p>
      </div>
    );
  if (error)
    return (
      <div
        role="alert"
        className="rounded-lg border border-error/30 bg-error/5 p-4 text-sm leading-7"
      >
        <p className="font-semibold">
          {preparing ? "طرح مقاله آماده نشد" : "مقالهٔ جدید آماده نشد"}
        </p>
        <p>
          {isArticleNetworkError(error)
            ? "ارتباط با سرور قطع شد. کمی بعد دوباره تلاش کنید."
            : (guidance[getErrorCode(error) ?? ""] ??
              getStandardErrorMessage(error))}
        </p>
        {research?.urls?.length ? (
          <div className="flex flex-wrap gap-x-3 text-sm">
            <span>منابع خوانده‌شده</span>
            {research.urls.map((url) => (
              <a
                key={url}
                className="link link-primary break-all"
                dir="ltr"
                href={url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {new URL(url).hostname.replace(/^www\./, "")}
              </a>
            ))}
          </div>
        ) : null}
        <p>متن قبلی شما تغییر نکرده است.</p>
        {getErrorCode(error) === "INSUFFICIENT_CREDITS" && (
          <a
            className="link link-primary"
            href="/billing"
            target="_blank"
            rel="noopener noreferrer"
          >
            مشاهدهٔ موجودی اکانت
          </a>
        )}
        <details className="mt-2 text-xs text-base-content/65">
          <summary className="cursor-pointer">جزئیات برای پشتیبانی</summary>
          <p>
            {stage}: {getStandardErrorMessage(error)}
          </p>
        </details>
      </div>
    );
  if (success)
    return (
      <p
        role="status"
        className="rounded-lg border border-success/30 bg-success/5 p-3 text-sm"
      >
        پیش‌نویس آماده شد.{" "}
        <a href="#article-preview" className="link font-medium">
          مشاهده و بازبینی مقاله
        </a>
      </p>
    );
  return null;
}
