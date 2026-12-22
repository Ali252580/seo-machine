import type { researchContentTarget } from "@/serverFunctions/contentResearch";

export function ArticleClusterSummary({
  evidence,
}: {
  evidence?: Awaited<ReturnType<typeof researchContentTarget>>;
}) {
  return (
    <section
      className="space-y-3 rounded-xl border-2 border-primary/30 bg-primary/5 p-4"
      aria-label="پیلار و کلاستر"
    >
      <h2 className="text-lg font-semibold">پیلار، کلاستر و لینک‌های داخلی</h2>
      <p className="text-sm leading-7">
        هر بار یک صفحه نوشته می‌شود. پیلار موضوع اصلی را پوشش می‌دهد و به صفحات
        مرتبط هر زیرموضوع لینک می‌دهد.
      </p>
      {evidence?.internalLinks && (
        <div className="space-y-2 rounded-lg bg-base-100 p-3">
          <h3 className="font-medium">لینک‌های داخلی از صفحات شناسایی‌شده</h3>
          <details className="text-xs leading-6 text-base-content/75">
            <summary className="cursor-pointer font-medium">
              اولویت لینک‌ها چگونه تعیین می‌شود؟
            </summary>
            <p className="text-xs leading-6 text-base-content/70">
              از ۱۰۰ امتیاز، تا ۴۰ برای ارتباط عنوان، ۲۰ برای حضور در نقشه، ۱۰
              برای مقاله و تا ۳۰ برای فرصت بهبود رتبه است. رتبه‌های ۴ تا ۲۰
              امتیاز بیشتری می‌گیرند. مقصد اصلی نقشه اولویت دارد. این امتیاز رشد
              رتبه را تضمین نمی‌کند.
            </p>
          </details>
          <p className="text-xs leading-6">
            {evidence.linkRankingStatus === "connected"
              ? "سرچ کنسول · ۲۸ روز نهایی · تا ۵۰۰۰ صفحه. نبود داده به معنی رتبهٔ صفر نیست."
              : "رتبه‌ها در دسترس نیستند. اولویت بر اساس موضوع و نقشه است."}
          </p>
          <p className="text-sm">
            {evidence.discoveredPageCount} صفحه بررسی و{" "}
            {evidence.internalLinks.length} مقصد مرتبط پیدا شد. لینک در صورت
            ارتباط با متن درج می‌شود.
          </p>
          {evidence.articleDiscoveryUnavailable && (
            <p role="status" className="text-sm text-warning">
              دریافت تازهٔ مقاله‌های سایت انجام نشد؛ از صفحات قبلی و نتایج
              وردپرس استفاده شد.
            </p>
          )}
          <ul className="space-y-2">
            {evidence.internalLinks.map((page) => (
              <li key={page.url}>
                {page.pageType === "portfolioCategory" && (
                  <span className="badge badge-sm me-2">نمونه‌کار مرتبط</span>
                )}
                <a
                  className="link link-primary"
                  href={page.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {page.title.split(/[|«»]/)[0]}
                </a>
                {page.anchors?.length ? (
                  <p className="text-xs leading-6">
                    عبارت‌های پیشنهادی برای لینک‌سازی: {page.anchors.join("، ")}
                  </p>
                ) : null}
                {page.linkScore !== undefined && (
                  <p className="text-xs text-primary">
                    امتیاز: {page.linkScore}/۱۰۰ ·{" "}
                    {page.position !== undefined
                      ? `رتبهٔ میانگین: ${page.position.toFixed(1)} · نمایش: ${page.impressions}`
                      : "بدون دادهٔ رتبه"}
                  </p>
                )}
              </li>
            ))}
          </ul>
          {!evidence.internalLinks.length && (
            <p className="text-sm">
              صفحهٔ مرتبط و قابل خواندن پیدا نشد. لینکی اضافه نمی‌شود.
            </p>
          )}
        </div>
      )}
      <p className="text-sm leading-7">
        برای اولویت دادن به لینک‌های داخلی، نقشهٔ پیلار و کلاستر را ذخیره کنید.
        صفحات دیگر تغییر نمی‌کنند.
      </p>
      {evidence?.clusterPlan && (
        <div className="rounded-lg bg-base-100 p-3">
          <h3 className="font-medium">
            نقش ذخیره‌شده:{" "}
            {evidence.clusterPlan.role === "pillar" ? "پیلار" : "کلاستر"}
          </h3>
          <ul className="mt-2 space-y-2">
            {evidence.clusterPlan.targets.map((page) => (
              <li key={page.url}>
                <a
                  className="link link-primary"
                  href={page.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {page.title}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!evidence ? (
        <p role="status">پس از «بررسی موضوع»، صفحات مرتبط را اینجا می‌بینید.</p>
      ) : (
        <>
          <h3 className="font-medium">
            محتوای پیدا‌شده: {evidence.pages.length.toLocaleString("fa-IR")}{" "}
            مورد
          </h3>
          <p className="text-sm">
            حداکثر هشت نامزد منتشرشده برای بررسی به SAM ارسال می‌شوند. درج لینک
            قطعی نیست.
          </p>
          {evidence.pages.length === 0 && (
            <p>
              {evidence.wordpressChecked
                ? "جست‌وجوی وردپرس نتیجه‌ای نداشت؛ مقصد لینک تأیید نشده است."
                : "وردپرس متصل نیست؛ مقصدهای منابع دیگر در بخش لینک‌های داخلی بالا بررسی می‌شوند."}
            </p>
          )}
          <ul className="max-h-80 space-y-2 overflow-auto">
            {evidence.pages.map((page) => (
              <li
                key={`${page.kind}-${page.id}`}
                className="rounded-lg border border-base-300 bg-base-100 p-3"
              >
                <p className="font-medium">
                  {page.title.rendered || "بدون عنوان"}
                </p>
                <p className="mt-1 break-all text-xs" dir="ltr">
                  {page.link}
                </p>
                <p className="mt-2 text-xs">
                  {page.status === "publish"
                    ? "منتشرشده · قابل بررسی برای لینک داخلی"
                    : "منتشرنشده · فقط برای بررسی هم‌پوشانی موضوع"}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
