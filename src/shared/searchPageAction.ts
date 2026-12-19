// Editorial heuristics, not causal claims or traffic forecasts.
export function searchPageAction(row: {
  position: number;
  sessions: number;
  keyEvents: number;
  engagementRate?: number;
  clicks: number;
  impressions: number;
}) {
  if (row.sessions < 20)
    return "نمونهٔ نشست‌ها کوچک است. عبارت‌های ورودی را بررسی کنید و پیش از بازنویسی دادهٔ بیشتری جمع کنید.";
  if (!row.keyEvents)
    return row.engagementRate !== undefined && row.engagementRate < 0.4
      ? "پاسخ اصلی و سرعت بارگذاری را در ابتدای صفحه بررسی کنید. ثبت رویدادهای کلیدی را هم آزمایش کنید."
      : "ثبت رویدادهای کلیدی را آزمایش کنید و مسیر کاربر از ورود تا اقدام اصلی صفحه را کوتاه‌تر کنید.";
  if (row.position > 10)
    return "پرسش‌های بی‌پاسخ را به همین صفحه اضافه کنید و از صفحات مرتبط به آن لینک بدهید. مسیر فعلی اقدام کاربر را حفظ کنید.";
  if (row.impressions >= 100 && row.clicks / row.impressions < 0.02)
    return "عنوان و توضیح صفحه را با عبارت پرتکرار مقایسه کنید و تغییر نرخ کلیک و رویدادهای کلیدی را بسنجید.";
  return "بخش‌های مؤثر صفحه را حفظ کنید. برای عبارت‌های نزدیک به رتبه‌های اول، پاسخ‌ها و لینک‌های داخلی را تکمیل کنید.";
}
