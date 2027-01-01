import { FREE_MAX_AUDIT_PAGES } from "@/shared/audit-limits";
import { isErrorCode, type ErrorCode } from "@/shared/error-codes";

const STANDARD_MESSAGES: Record<ErrorCode, string> = {
  UNAUTHENTICATED: "برای ادامه دوباره وارد حساب شوید.",
  AUTH_CONFIG_MISSING: "تنظیمات ورود کامل نیست. با مدیر سامانه تماس بگیرید.",
  PAYMENT_REQUIRED: "برای استفاده از این بخش، اشتراک فعال لازم است.",
  INSUFFICIENT_CREDITS: "شارژ اکانت برای این کار کافی نیست.",
  FORBIDDEN: "به این بخش دسترسی ندارید. از مدیر فضای کاری دسترسی بخواهید.",
  NOT_FOUND: "مورد درخواستی پیدا نشد. فهرست را به‌روز کنید.",
  AUDIT_CAPACITY_REACHED:
    "ظرفیت ممیزی اکانت پر شده است. برای ممیزی جدید، گزارش‌های قدیمی را بررسی کنید.",
  AUDIT_PAGE_LIMIT_EXCEEDED: `در طرح رایگان، هر ممیزی حداکثر ${FREE_MAX_AUDIT_PAGES.toLocaleString("fa-IR")} صفحه را بررسی می‌کند. تعداد صفحه‌ها را کاهش دهید یا طرح را ارتقا دهید.`,
  AUDIT_ALREADY_RUNNING:
    "تعداد ممیزی‌های هم‌زمان به سقف رسیده است. پس از پایان یکی از آن‌ها دوباره تلاش کنید.",
  VALIDATION_ERROR:
    "اطلاعات واردشده معتبر نیست. داده‌ها را بررسی کنید و دوباره تلاش کنید.",
  CRAWL_TARGET_BLOCKED:
    "خزش این نشانی مجاز نیست. نشانی عمومی صفحه را بررسی کنید.",
  BACKLINKS_BILLING_ISSUE:
    "دادهٔ تازه در دسترس نیست. حساب سرویس DataForSEO مشکل پرداخت یا موجودی دارد. مدیر سرویس باید حساب تأمین‌کننده را بررسی کند. شارژ اعتبار SEO Machine این مشکل را برطرف نمی‌کند.",
  AI_SEARCH_BILLING_ISSUE:
    "سرویس جست‌وجو مشکل پرداخت دارد. مدیر سامانه باید حساب سرویس را بررسی کند.",
  DATAFORSEO_AUTH_FAILED:
    "اتصال به سرویس داده برقرار نشد. مدیر سامانه باید دسترسی سرویس را بررسی کند.",
  EMBEDDING_FAILED:
    "پردازش حافظهٔ پروژه کامل نشد. دسترسی به صفحات و سرویس تحلیل را بررسی کنید.",
  OPENAI_SEARCH_CONFIG:
    "اتصال به سرویس جست‌وجو برقرار نشد. مدیر سامانه کلید و دسترسی سرویس را بررسی کند.",
  OPENAI_SEARCH_QUOTA:
    "اعتبار یا سقف مصرف API در حساب سرویس جست‌وجو کافی نیست. مدیر سامانه وضعیت حساب سرویس جست‌وجو را بررسی کند.",
  OPENAI_SEARCH_UNAVAILABLE: "جست‌وجوی وب کامل نشد. کمی بعد دوباره تلاش کنید.",
  IMAGE_PROVIDER_CONFIG:
    "دسترسی سرویس تصویر برقرار نیست. مدیر سایت باید کلید و اعتبار سرویس را بررسی کند.",
  IMAGE_PROMPT_REJECTED:
    "سرویس تصویر این توصیف را نپذیرفت. توصیف دیگری بنویسید.",
  RATE_LIMITED: "تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کنید.",
  UPSTREAM_UNAVAILABLE:
    "سرویس داده موقتاً در دسترس نیست. کمی بعد دوباره تلاش کنید.",
  CONFLICT:
    "اطلاعات با داده‌های ثبت‌شده تداخل دارد. اطلاعات فعلی را بررسی کنید.",
  INTERNAL_ERROR:
    "درخواست کامل نشد. دوباره تلاش کنید و اگر مشکل ادامه داشت به پشتیبانی اطلاع دهید.",
};

// Setup errors cross the wire as "CODE: detail" (see toClientError) so the
// user sees the server's specific guidance while code-driven UI (error cards,
// redirects) still keys off the code.
function splitCodedMessage(
  message: string,
): { code: ErrorCode; detail: string } | null {
  const separatorIndex = message.indexOf(": ");
  if (separatorIndex === -1) return null;
  const code = message.slice(0, separatorIndex);
  if (!isErrorCode(code)) return null;
  return { code, detail: message.slice(separatorIndex + 2) };
}

export function getStandardErrorMessage(
  error: unknown,
  fallback: string = STANDARD_MESSAGES.INTERNAL_ERROR,
): string {
  if (!(error instanceof Error)) return fallback;
  if (error.name === "TimeoutError")
    return "پاسخ سرور در زمان تعیین‌شده نرسید. وضعیت درخواست را بررسی کنید.";
  if (
    /^(Failed to fetch|Load failed|NetworkError when attempting to fetch resource\.?)$/i.test(
      error.message,
    )
  )
    return "اتصال به سرور برقرار نشد. اینترنت را بررسی کنید و دوباره تلاش کنید.";
  if (isErrorCode(error.message)) return STANDARD_MESSAGES[error.message];
  const coded = splitCodedMessage(error.message);
  if (coded) return coded.detail;
  if (error.message) return error.message;
  return fallback;
}

export function getErrorCode(error: unknown): ErrorCode | null {
  if (!(error instanceof Error)) return null;
  if (isErrorCode(error.message)) return error.message;
  return splitCodedMessage(error.message)?.code ?? null;
}
