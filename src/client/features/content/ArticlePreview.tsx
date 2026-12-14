import { useState } from "react";
import { Maximize2, Monitor, Pencil, Smartphone, X } from "lucide-react";
import { Modal } from "@/client/components/Modal";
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

type Viewport = "desktop" | "mobile";

function ViewportPicker({
  value,
  onChange,
}: {
  value: Viewport;
  onChange: (value: Viewport) => void;
}) {
  return (
    <div role="group" aria-label="اندازهٔ پیش‌نمایش" className="join">
      {(
        [
          ["desktop", "دسکتاپ", Monitor],
          ["mobile", "موبایل", Smartphone],
        ] as const
      ).map(([viewport, label, Icon]) => (
        <button
          key={viewport}
          type="button"
          aria-pressed={value === viewport}
          className={`join-item btn btn-sm ${value === viewport ? "btn-primary" : "btn-outline"}`}
          onClick={() => onChange(viewport)}
        >
          <Icon size={15} aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}

function ReadingPane({
  srcDoc,
  viewport,
}: {
  srcDoc: string;
  viewport: Viewport;
}) {
  return (
    <div className="flex justify-center rounded-xl bg-base-200 p-2 sm:p-3">
      <iframe
        title="نمای خواندن مقاله"
        sandbox=""
        referrerPolicy="no-referrer"
        className={`h-[min(72dvh,52rem)] w-full rounded-lg border border-base-300 bg-white ${viewport === "mobile" ? "max-w-[390px]" : ""}`}
        srcDoc={srcDoc}
      />
    </div>
  );
}

export function ArticlePreview({
  content,
  keyword,
  title,
  structure,
  domain,
  verifiedLinks,
  targetWords,
  generating = false,
  generationFailed = false,
}: {
  content: string;
  keyword: string;
  title: string;
  structure: ReturnType<typeof inspectArticleDraft>;
  domain?: string;
  verifiedLinks?: string[];
  targetWords?: number;
  generating?: boolean;
  generationFailed?: boolean;
}) {
  const [viewport, setViewport] = useState<Viewport>("desktop");
  const [readerOpen, setReaderOpen] = useState(false);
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
  const showTitle =
    title.trim() &&
    normalizeTopicText(title) !==
      normalizeTopicText(structure.outline[0]?.title ?? "");
  const safeTitle = title
    .trim()
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const srcDoc = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><style>
    body{margin:0;background:#fff;color:#17222f;font:16px/1.95 Tahoma,Arial,sans-serif;overflow-wrap:anywhere}
    article{max-width:70ch;margin:auto;padding:clamp(16px,5vw,46px)}
    h1,h2,h3{line-height:1.55;color:#10243a}h1{font-size:clamp(1.45rem,4vw,2.1rem);margin:0 0 1.2em}h2{font-size:1.36rem;margin:1.7em 0 .45em}h3{font-size:1.12rem;margin:1.35em 0 .4em}
    p{margin:0 0 1em}ul,ol{padding-inline-start:1.5em;margin-block:0 1.15em}li+li{margin-block-start:.35em}a{color:#14549b;text-underline-offset:.2em}
    pre{white-space:pre-wrap}table{display:block;max-width:100%;overflow-x:auto}img{max-width:100%;height:auto}
  </style></head><body><article>${showTitle ? `<h1>${safeTitle}</h1>` : ""}${content}</article></body></html>`;
  return (
    <section className="min-w-0 space-y-4 rounded-xl border border-base-300 bg-base-100 p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">پیش‌نمایش مقاله</h2>
        <a href="#article-editor" className="btn btn-ghost btn-sm">
          <Pencil size={15} aria-hidden="true" /> ویرایش متن
        </a>
      </header>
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <ViewportPicker value={viewport} onChange={setViewport} />
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => setReaderOpen(true)}
            >
              <Maximize2 size={15} aria-hidden="true" /> نمای خواندن
            </button>
          </div>
          <dl
            className={`grid ${domain ? "grid-cols-3" : "grid-cols-2"} gap-2 text-sm`}
          >
            <div className="rounded-lg bg-base-200/75 p-2.5">
              <dt className="text-xs opacity-70">واژه</dt>
              <dd className="mt-1 font-semibold">
                {wordCount.toLocaleString("fa-IR")}
              </dd>
            </div>
            <div className="rounded-lg bg-base-200/75 p-2.5">
              <dt className="text-xs opacity-70">بخش</dt>
              <dd className="mt-1 font-semibold">
                {distinctSections.toLocaleString("fa-IR")}
              </dd>
            </div>
            {domain && (
              <div className="rounded-lg bg-base-200/75 p-2.5">
                <dt className="text-xs opacity-70">لینک داخلی</dt>
                <dd className="mt-1 font-semibold">
                  {internal.length.toLocaleString("fa-IR")}
                </dd>
              </div>
            )}
          </dl>
          <ReadingPane srcDoc={srcDoc} viewport={viewport} />
          <details className="rounded-lg border border-base-300 px-3 text-sm">
            <summary className="cursor-pointer py-3 font-semibold">
              بازبینی سئوی پیش‌نویس
            </summary>
            <ul className="space-y-2 pb-3 leading-6 text-base-content/80">
              <li>
                {wordCount < ARTICLE_MIN_WORDS ||
                distinctSections < ARTICLE_MIN_SECTIONS
                  ? "برای ذخیره در وردپرس، دست‌کم ۱۸۰ واژه و دو بخش با تیتر متفاوت نیاز است."
                  : "تعداد واژه‌ها و بخش‌ها به حداقل لازم برای ذخیره در وردپرس رسیده است."}
              </li>
              {targetWords !== undefined && wordCount < targetWords && (
                <li>
                  این پیش‌نویس از هدف نگارش (
                  {targetWords.toLocaleString("fa-IR")} واژه) کوتاه‌تر است.
                  بخش‌های اصلی را با مثال، معیار تصمیم یا جزئیات تأییدشده کامل
                  کنید.
                </li>
              )}
              {structure.repeatedHeadings > 0 && (
                <li>
                  {structure.repeatedHeadings.toLocaleString("fa-IR")} تیتر بخش
                  تکراری است. هر بخش را به یک پرسش مشخص اختصاص دهید یا دو بخش را
                  ادغام کنید.
                </li>
              )}
              {structure.editorNotes && (
                <li>
                  بخشی از متن خطاب به نویسنده است یا دربارهٔ هدف جست‌وجو توضیح
                  می‌دهد. آن را به پاسخی مستقیم برای خواننده تبدیل کنید.
                </li>
              )}
              {structure.repeatedParagraphs > 0 && (
                <li>
                  پاراگراف‌های تکراری را ادغام کنید تا هر بخش مطلب تازه‌ای داشته
                  باشد.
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
          </details>
          {readerOpen && (
            <Modal
              maxWidth="max-w-5xl"
              labelledBy="article-reader-title"
              onClose={() => setReaderOpen(false)}
              dismissOnBackdrop
            >
              <header className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="article-reader-title" className="font-semibold">
                  نمای خواندن مقاله
                </h2>
                <ViewportPicker value={viewport} onChange={setViewport} />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setReaderOpen(false)}
                >
                  <X size={15} aria-hidden="true" /> بستن
                </button>
              </header>
              <ReadingPane srcDoc={srcDoc} viewport={viewport} />
            </Modal>
          )}
        </>
      )}
    </section>
  );
}
