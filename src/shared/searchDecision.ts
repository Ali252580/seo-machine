import { defaultPolicy } from "./automationPolicy";
type Metrics = { clicks: number; impressions: number; position: number };
export function validateDimensions(
  scope: "overall" | "generativeAi",
  dimensions: string[],
) {
  return (
    scope === "overall" ||
    !dimensions.some((d) => ["query", "position"].includes(d))
  );
}
export function diagnose(
  before: Metrics,
  after: Metrics,
  policy = defaultPolicy,
  technical = false,
) {
  const loss = before.clicks - after.clicks;
  const ctr0 = before.impressions ? before.clicks / before.impressions : 0;
  const ctr1 = after.impressions ? after.clicks / after.impressions : 0;
  const impressionEffect = (after.impressions - before.impressions) * ctr0;
  const ctrEffect = after.impressions * (ctr1 - ctr0);
  const rank = after.position - before.position;
  const low =
    before.clicks < policy.baseline ||
    loss < policy.drop ||
    loss * 100 < policy.relative * before.clicks ||
    !before.impressions ||
    !after.impressions;
  const state = low
    ? "low_sample"
    : technical && rank > 1
      ? "technical"
      : after.position > 0 && after.position <= 3
        ? "protect"
        : "review";
  const signal =
    rank > 1 ? "position" : impressionEffect < ctrEffect ? "mix" : "snippet";
  const instruction =
    state === "low_sample"
      ? "نمونهٔ کوچک یا زیر آستانه · فقط پایش شود."
      : state === "technical"
        ? "ابتدا خطای فنی و وضعیت ایندکس را بررسی کنید."
        : (state === "protect"
            ? "حفظ صفحهٔ پربازدید · از بازنویسی کامل خودداری کنید. "
            : "") +
          (signal === "mix"
            ? "ترکیب عبارت‌ها و تغییر تقاضا را بررسی کنید."
            : signal === "snippet"
              ? "عنوان و توضیحات نتیجه را در جایگاه مشابه بررسی کنید."
              : "افت جایگاه، تغییر نشانی مقصد و وضعیت ایندکس را بررسی کنید.");
  return { state, signal, impressionEffect, ctrEffect, instruction };
}
