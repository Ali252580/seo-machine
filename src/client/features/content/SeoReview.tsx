import { KeywordReview, type ReviewSources } from "./KeywordReview";
import { editingNotes } from "./articleEditing";
import { Link } from "@tanstack/react-router";
import type { inspectArticleDraft } from "@/shared/articleDraft";

export function SeoReview({
  projectId,
  title,
  structure,
  alt,
  keyword,
  comparison,
  ...sources
}: ReviewSources & {
  projectId: string;
  title: string;
  structure: ReturnType<typeof inspectArticleDraft>;
  alt?: string;
  keyword: string;
  comparison: boolean;
}) {
  const { text, outline } = structure;
  if (!text.trim()) return null;
  const notes = editingNotes(structure, keyword, comparison);
  const summary = text.replace(/\s+/g, " ").trim().slice(0, 160);
  const meta =
    summary.length < 160 ? summary : summary.replace(/\s+\S*$/, "") + "…";
  const ending = text.slice(-500);
  const action =
    /(?:تماس بگیرید|درخواست دهید|مشاوره بگیرید|بخوانید|ببینید|مقایسه کنید|ثبت کنید|شروع کنید|بررسی کنید|انتخاب کنید|سفارش دهید|دانلود کنید|رزرو کنید)/.test(
      ending,
    );
  const params = { projectId };
  return (
    <details className="rounded-xl border border-base-300 p-4 text-sm leading-7">
      <summary className="cursor-pointer font-semibold">
        ۶ · بازبینی لحن و سئو{" "}
        {notes.length > 0 && (
          <span className="badge badge-warning">
            {notes.length.toLocaleString("fa-IR")} پیشنهاد
          </span>
        )}
      </summary>
      <div className="mt-3 space-y-3">
        <KeywordReview
          {...sources}
          keyword={keyword}
          title={title}
          structure={structure}
        />
        {notes.length > 0 && (
          <div className="rounded-lg bg-base-200/60 p-3">
            <h3 className="font-semibold">پیشنهادهای ویرایش همین متن</h3>
            <ul className="list-inside list-disc">
              {notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </div>
        )}
        <h3 className="font-semibold">پیش‌نمایش پیشنهادی برای جست‌وجو</h3>
        <div className="rounded-lg bg-base-200/50 p-3 break-words">
          <p className="font-semibold text-primary">
            {title || "عنوان صفحه را بنویسید"}
          </p>
          <p>{meta}</p>
        </div>
        <p>
          این گزیده از ابتدای متن است. توضیحات متا را با وعدهٔ مشخص و متناسب با
          صفحه در سایت ثبت کنید.
        </p>
        <ul className="list-inside list-disc">
          <li>
            عنوان اصلی را در قالب سایت به‌عنوان H1 بررسی کنید.{" "}
            {outline[0]?.level === 2
              ? "ساختار متن با H2 شروع می‌شود."
              : "اولین بخش متن را با H2 آغاز کنید و H3 را برای زیربخش‌ها بگذارید."}
          </li>
          <li>
            {alt === undefined
              ? "برای تصاویر معنادار توضیح جایگزین بنویسید."
              : !alt.trim() || title.trim() === alt.trim()
                ? "توضیح جایگزین تصویر را با توصیف خود تصویر کامل کنید."
                : "متن جایگزین تصویر · " + alt}
          </li>
          <li>
            {action
              ? "پایان متن احتمالاً دعوت به اقدام دارد. ارتباط آن را با هدف پروژه و مقصد لینک بررسی کنید."
              : "در پایان، یک قدم عملی متناسب با نیاز خواننده پیشنهاد کنید."}
          </li>
          <li>
            <Link
              className="link link-primary"
              to="/p/$projectId/clusters"
              params={params}
            >
              نقشهٔ موضوعی
            </Link>{" "}
            را برای لینک برگشتی از صفحات مرتبط بررسی کنید.
          </li>
        </ul>
        <h3 className="font-semibold">پس از انتشار</h3>
        <p>
          <Link
            className="link link-primary"
            to="/p/$projectId/audit"
            params={params}
          >
            ممیزی سایت
          </Link>{" "}
          را اجرا کنید. در صفحهٔ زنده وضعیت دسترسی، ایندکس، نشانی اصلی، نقشهٔ
          سایت، robots.txt، HTTPS، دادهٔ ساختاریافته و سرعت موبایل را بررسی
          کنید.
        </p>
        <p>
          یک نمونه یا جدول مفید برای معرفی در شبکه‌های اجتماعی و پاسخ به
          پرسش‌های مرتبط انتخاب کنید.{" "}
          <Link
            className="link link-primary"
            to="/p/$projectId/brand-lookup"
            params={params}
          >
            اشاره به برند
          </Link>{" "}
          و{" "}
          <Link
            className="link link-primary"
            to="/p/$projectId/backlinks"
            params={params}
          >
            لینک‌های ورودی
          </Link>{" "}
          را پیگیری کنید. برای لینک تبلیغاتی از ناشر برچسب sponsored بخواهید.
        </p>
        <p>
          تغییر{" "}
          <Link
            className="link link-primary"
            to="/p/$projectId/search-performance"
            params={params}
          >
            کلیک و نمایش
          </Link>{" "}
          و{" "}
          <Link
            className="link link-primary"
            to="/p/$projectId/rank-tracking"
            params={params}
          >
            رتبهٔ کلمه
          </Link>{" "}
          را پس از انتشار مقایسه کنید.
        </p>
      </div>
    </details>
  );
}
