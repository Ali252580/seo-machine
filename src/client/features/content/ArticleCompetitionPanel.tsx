import { Link } from "@tanstack/react-router";
import {
  clusterSearchTopic,
  estimatedPageIntent,
  sameSitePage,
} from "@/shared/contentClusters";
import { pageIdentity, suggestedPrimary } from "@/shared/articleCompetition";
import type { checkTopicCoverage } from "@/serverFunctions/contentResearch";
import type { competingDrafts } from "./contentWorkspaceData";

type Props = {
  domain: string;
  projectId: string;
  keyword: string;
  target?: string;
  busy: boolean;
  pages: { url: string; title: string }[];
  drafts: ReturnType<typeof competingDrafts>;
  coverage?: Awaited<ReturnType<typeof checkTopicCoverage>> | null;
  scope: string;
  setScope: (s: string) => void;
  approved: boolean;
  approve: () => void;
  merge: string;
  setMerge: (url: string) => void;
};
const f = (n: number) =>
  n.toLocaleString("fa-IR", { maximumFractionDigits: 1 });
export function ArticleCompetitionPanel(p: Props) {
  const metrics = p.coverage?.metrics ?? [];
  const primary = suggestedPrimary(metrics);
  return (
    <section
      aria-label="مقایسهٔ صفحات مشابه"
      className="space-y-3 rounded-xl border border-base-300 bg-base-200/40 p-4 text-sm leading-7"
    >
      <h3 className="font-bold">مقایسهٔ صفحات مشابه</h3>
      <p>
        {p.coverage?.gscStatus === "connected" ? (
          metrics.length ? (
            <>
              عملکرد برای عبارت دقیق «{p.keyword}» در سه ماه اخیر. تغییر جایگاه،
              مقایسهٔ میانگین دو دورهٔ ۱۴ روزه است.
            </>
          ) : (
            "سرچ کنسول برای همین عبارت در سه ماه اخیر نمایشی گزارش نکرده است."
          )
        ) : p.coverage?.gscStatus === "not_connected" ? (
          "سرچ کنسول متصل نیست. مقایسه بر اساس صفحات شناخته‌شده و پیش‌نویس‌های این مرورگر است."
        ) : (
          "دادهٔ سرچ کنسول برای مقایسه در دسترس نیست."
        )}
      </p>
      {p.pages.length > 0 && (
        <p>
          صفحه‌ها را باز کنید و ببینید آیا به یک پرسش پاسخ می‌دهند. نمایش برای
          یک عبارت به‌تنهایی دلیل ادغام نیست.
        </p>
      )}
      <ul className="space-y-2">
        {p.pages.map((page) => {
          const id = pageIdentity(page.url);
          const m = metrics.find((item) => item.url === id);
          const editable = sameSitePage(page.url, p.domain);
          const intent = estimatedPageIntent(page.title);
          const current = Boolean(p.target && pageIdentity(p.target) === id);
          return (
            <li
              key={id}
              className="space-y-1 rounded-lg border border-base-300 bg-base-100 p-3"
            >
              <a
                className="link font-medium"
                href={page.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {page.title || clusterSearchTopic(page.url) || page.url}
              </a>
              <bdi dir="ltr" className="block break-all text-xs">
                {page.url}
              </bdi>
              <p>
                {intent
                  ? `هدف احتمالی از عنوان یا نشانی: ${intent}`
                  : "هدف صفحه از عنوان مشخص نیست؛ محتوای آن را بررسی کنید."}
              </p>
              {current && <strong>صفحهٔ در حال بهبود · </strong>}
              {primary === id && (
                <strong>نامزد صفحهٔ اصلی · بیشترین کلیک برای همین عبارت</strong>
              )}
              <p>
                {m ? (
                  <>
                    {f(m.clicks)} کلیک · {f(m.impressions)} نمایش · میانگین
                    جایگاه {f(m.position)} ·{" "}
                    {m.change === null
                      ? "روند نامشخص"
                      : Math.abs(m.change) < 0.05
                        ? "جایگاه ثابت"
                        : f(Math.abs(m.change)) +
                          (m.change > 0 ? " رتبه بهبود" : " رتبه افت")}
                  </>
                ) : (
                  "برای این نشانی، آمار قابل نمایش نداریم."
                )}
              </p>
              {!current && editable && (
                <div className="flex flex-wrap gap-2">
                  <Link
                    className="btn btn-sm btn-outline"
                    to="/p/$projectId/content"
                    params={{ projectId: p.projectId }}
                    search={{
                      page: page.url,
                      title: (page.title || clusterSearchTopic(page.url)).slice(
                        0,
                        180,
                      ),
                      keyword: p.keyword,
                    }}
                  >
                    بهبود همین صفحه
                  </Link>
                  {p.target && (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      aria-pressed={p.merge === page.url}
                      disabled={p.busy}
                      onClick={() =>
                        p.setMerge(p.merge === page.url ? "" : page.url)
                      }
                    >
                      {p.merge === page.url
                        ? "لغو انتخاب ادغام"
                        : "انتخاب به‌عنوان منبع ادغام"}
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {p.pages.length >= 2 && !p.target && (
        <p>
          برای ادغام، ابتدا «بهبود همین صفحه» را برای صفحه‌ای که می‌خواهید حفظ
          شود بزنید. پس از بررسی موضوع، صفحهٔ دوم را به‌عنوان منبع ادغام انتخاب
          کنید.
        </p>
      )}
      {p.merge && (
        <p role="status">
          با دکمهٔ نگارش، پیش‌نویس ادغام در صفحهٔ فعلی ساخته می‌شود. پس از
          بازبینی و تأیید شما، اگر صفحهٔ دوم بازنشسته می‌شود، لینک‌های داخلی آن
          را به صفحهٔ اصلی تغییر دهید و ریدایرکت ۳۰۱ تنظیم کنید. سایت زنده در
          این مرحله تغییری نمی‌کند.
        </p>
      )}
      {p.drafts.length > 0 && (
        <div>
          <h4 className="font-semibold">پیش‌نویس‌های مرتبط در همین مرورگر</h4>
          <ul>
            {p.drafts.map((d) => (
              <li key={d.mode + (d.page ?? d.draft)}>
                <Link
                  className="link"
                  to="/p/$projectId/content"
                  params={{ projectId: p.projectId }}
                  search={{
                    mode: d.mode,
                    page: d.page,
                    draft: d.draft,
                    title: d.title,
                    keyword: d.keyword,
                  }}
                >
                  {d.title}
                </Link>
                {d.exact
                  ? " · کلمه یا عنوان یکسان؛ همین پیش‌نویس را ادامه دهید."
                  : " · موضوع نزدیک"}
              </li>
            ))}
          </ul>
        </div>
      )}
      {!p.target &&
        (p.pages.length > 0 || p.drafts.length > 0) &&
        !p.drafts.some((d) => d.exact) &&
        p.coverage?.checked && (
          <div className="space-y-2">
            <label className="grid gap-1 font-medium">
              مقالهٔ جدید چه پرسش متفاوتی را پاسخ می‌دهد؟
              <textarea
                className="textarea textarea-bordered w-full"
                value={p.scope}
                maxLength={300}
                disabled={p.busy}
                onChange={(e) => p.setScope(e.target.value)}
                placeholder="مثلاً این مقاله دربارهٔ نگهداری پس از اجراست. هزینه و سفارش اجرا در صفحهٔ خدمات پوشش داده شده است."
              />
            </label>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              disabled={p.busy || p.approved || p.scope.trim().length < 12}
              onClick={p.approve}
            >
              {p.approved
                ? "محدودهٔ نگارش تأیید شد"
                : "صفحات را بررسی کردم؛ هدف مقاله متفاوت است"}
            </button>
          </div>
        )}
    </section>
  );
}
