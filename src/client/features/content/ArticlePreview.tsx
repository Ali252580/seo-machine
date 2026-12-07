import {
  ARTICLE_MIN_SECTIONS,
  ARTICLE_MIN_WORDS,
  articleContainsKeyword,
  type inspectArticleDraft,
} from "@/shared/articleDraft";
import { normalizeTopicText, sameSitePage } from "@/shared/contentClusters";

function linkTarget(value: string) {
  const url = new URL(value);
  return `${url.hostname.replace(/^www\./, "")}${url.pathname.replace(/\/$/, "")}${url.search}`;
}

export function ArticlePreview({
  content,
  keyword,
  title,
  structure,
  domain,
  verifiedLinks,
  generating = false,
  generationFailed = false,
}: {
  content: string;
  keyword: string;
  title: string;
  structure: ReturnType<typeof inspectArticleDraft>;
  domain?: string;
  verifiedLinks?: string[];
  generating?: boolean;
  generationFailed?: boolean;
}) {
  const { text, wordCount, distinctSections, supportedHtml, links } = structure;
  const internal = domain
    ? links.filter(({ href }) => sameSitePage(href, domain))
    : [];
  const vagueLinks = links.filter(({ label }) =>
    /^(?:|اینجا|اینجا کلیک کنید|کلیک کنید|بیشتر|بیشتر بخوانید|ادامه مطلب|click here|read more)$/.test(
      normalizeTopicText(label),
    ),
  );
  const verified = new Set(
    domain
      ? verifiedLinks
          ?.filter((href) => sameSitePage(href, domain))
          .map(linkTarget)
      : [],
  );
  const verifiedCount = internal.filter(({ href }) =>
    verified.has(linkTarget(href)),
  ).length;
  return (
    <section className="min-w-0 rounded-xl border border-base-300 p-4">
      <h2 className="mb-3 font-medium">پیش‌نمایش مقاله</h2>
      {generating ? (
        <p role="status" className="p-6 text-sm leading-7">
          نگارش مقالهٔ جدید در حال انجام است. پس از پایان، متن تازه اینجا نمایش
          داده می‌شود؛ پیش‌نویس قبلی تا آن زمان محفوظ است.
        </p>
      ) : !content.trim() ? (
        <p className="rounded-lg border border-dashed border-base-300 p-6 text-sm leading-7 text-base-content/70">
          پس از نگارش یا واردکردن متن، پیش‌نمایش مقاله اینجا نمایش داده می‌شود.
          ابتدا کلمهٔ هدف و عنوان را در فرم وارد کنید.
        </p>
      ) : (
        <>
          {generationFailed && (
            <p role="status" className="mb-3 text-sm text-warning">
              نگارش جدید کامل نشد؛ متن زیر پیش‌نویس قبلی است. جزئیات خطا کنار
              دکمهٔ نگارش نمایش داده شده است.
            </p>
          )}
          <section
            aria-label="بازبینی سئوی پیش‌نویس"
            className="mb-4 space-y-2 rounded-lg border border-base-300 bg-base-200/50 p-4 text-sm"
          >
            <h3 className="font-semibold">بازبینی سئوی پیش‌نویس</h3>
            <ul className="space-y-2 text-base-content/80">
              <li>
                {wordCount.toLocaleString("fa-IR")} واژه و{" "}
                {distinctSections.toLocaleString("fa-IR")} بخش با تیتر متفاوت
                {wordCount < ARTICLE_MIN_WORDS ||
                distinctSections < ARTICLE_MIN_SECTIONS
                  ? " · حداقل لازم برای ذخیره در وردپرس ۱۸۰ واژه و دو بخش است."
                  : " · ساختار لازم برای ذخیره در وردپرس برقرار است."}
              </li>
              {structure.repeatedHeadings > 0 && (
                <li>
                  {structure.repeatedHeadings.toLocaleString("fa-IR")} تیتر بخش
                  تکراری است. هر بخش را به یک پرسش مشخص اختصاص دهید یا دو بخش را
                  ادغام کنید.
                </li>
              )}
              {vagueLinks.length > 0 && (
                <li>
                  متن {vagueLinks.length.toLocaleString("fa-IR")} لینک، مقصد را
                  مشخص نمی‌کند. به‌جای «اینجا» یا «بیشتر بخوانید»، موضوع صفحهٔ
                  مقصد را بنویسید.
                </li>
              )}
              {keyword.trim() && (
                <li>
                  {articleContainsKeyword(title, keyword) &&
                  articleContainsKeyword(text, keyword)
                    ? "عبارت هدف در عنوان و متن دیده شد. طبیعی‌بودن کاربرد آن را بررسی کنید."
                    : "عنوان و متن را از نظر پاسخ به نیاز جست‌وجوگر بازبینی کنید."}
                </li>
              )}
              {domain && (
                <li>
                  {internal.length.toLocaleString("fa-IR")} لینک داخلی در متن
                  {verifiedLinks !== undefined && (
                    <>
                      {" "}
                      · {verifiedCount.toLocaleString("fa-IR")} مورد با مقصدهای
                      بررسی‌شده منطبق است.
                    </>
                  )}
                  {verifiedLinks !== undefined &&
                    (internal.length !== verifiedCount ||
                      (!internal.length && verified.size > 0)) && (
                      <>
                        {" "}
                        <a href="#article-evidence" className="link">
                          مقصدهای مرتبط را بررسی کنید
                        </a>
                        .
                      </>
                    )}
                </li>
              )}
              {!supportedHtml && (
                <li className="text-warning">
                  قالب‌بندی متن برای ارسال به وردپرس نیاز به اصلاح دارد.
                </li>
              )}
            </ul>
          </section>
          <iframe
            key={content}
            title="پیش‌نمایش مقاله"
            sandbox=""
            className="min-h-[650px] w-full rounded-lg border border-base-300 bg-white"
            srcDoc={`<html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>body{font:16px/2 sans-serif;padding:16px;color:#17222f;overflow-wrap:anywhere}h2,h3{line-height:1.5}pre{white-space:pre-wrap}table{display:block;max-width:100%;overflow-x:auto}img{max-width:100%;height:auto}</style>${content}</html>`}
          />
        </>
      )}
    </section>
  );
}
