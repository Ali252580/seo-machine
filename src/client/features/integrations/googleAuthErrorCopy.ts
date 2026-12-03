/**
 * Plain-language copy for Google OAuth failures, shared by the connect-surface
 * inline alert (GoogleLinkErrorAlert) and the /auth-error fallback page.
 * `code` is the `error` query param Better Auth appends on its error
 * redirects.
 *
 * `providerLabel` ("Search Console" / "Google Analytics") is set when the
 * failure came from a connect flow; without it the copy reads as a Google
 * sign-in failure.
 */
export function googleAuthErrorCopy(
  code: string,
  providerLabel?: string,
): { title: string; description: string } {
  const action = providerLabel ? `اتصال به ${providerLabel}` : "ورود با گوگل";

  switch (code) {
    case "state_mismatch":
      return {
        title: `${action} کامل نشد`,
        description:
          "مهلت این درخواست تمام شد یا فرایند قطع شد. دوباره در یک تب مرورگر تلاش کنید و مراحل گوگل را تا ۱۰ دقیقه کامل کنید. اگر خطا تکرار شد، تنظیمات کوکی این سایت را بررسی کنید.",
      };
    case "access_denied":
      return {
        title: `${action} لغو شد`,
        description:
          "صفحهٔ مجوز گوگل بسته شد یا مجوز رد شد. می‌توانید دوباره تلاش کنید.",
      };
    case "account_already_linked_to_different_user":
      return {
        title: "این حساب گوگل قبلاً متصل شده است",
        description: providerLabel
          ? `درخواست اتصال به ${providerLabel} با روش قدیمی انجام شد. به پروژه برگردید و «افزودن حساب گوگل» را انتخاب کنید.`
          : "این حساب گوگل به کاربر دیگری در OpenSEO متصل است. با همان کاربر وارد شوید یا با پشتیبانی تماس بگیرید.",
      };
    default:
      return {
        title: `${action} کامل نشد`,
        description:
          "ارتباط با گوگل برقرار نشد. دوباره تلاش کنید و اگر خطا تکرار شد، با پشتیبانی تماس بگیرید.",
      };
  }
}
