import { writingSkillLabels } from "@/shared/writingProfiles";
import {
  writingProfiles,
  resolveWritingProfile,
} from "@/shared/writingProfiles";
import { ArticleReviewStatus } from "./ArticleReviewStatus";

import { keys as typedKeys } from "remeda";
import type { ProjectEditorState } from "./useProjectEditor";
export function EditorTopicFields({
  targetPage,
  suggestedBrief,
  blog,
  referenceUrls,
  setReferenceUrls,
  referenceTranslation,
  setReferenceTranslation,
  researchWeb,
  setResearchWeb,
  generation,
  brief,
  setBrief,
  profile,
  setProfile,
  keyword,
  setKeyword,
  title,
  setTitle,
  slug,
  setSlug,
  content,
  setKind,
  kind,
  activeWritingProfile,
  suggestedSlug,
  badReferences,
  needsSearch,
  sharedStudy,
  controlsBusy,
}: ProjectEditorState) {
  return (
    <>
      <h2 className="text-lg font-semibold">۲ · موضوع و هدف نوشته</h2>
      <label className="grid gap-1 text-sm">
        کلمهٔ کلیدی هدف
        <input
          className="input input-bordered w-full"
          disabled={controlsBusy}
          value={keyword}
          maxLength={100}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder="کلمهٔ کلیدی مرتبط با این پروژه"
        />
      </label>
      <label className="grid gap-1 text-sm">
        {blog ? "عنوان مقالهٔ وبلاگ" : "عنوان صفحه"}
        <input
          className="input input-bordered w-full"
          disabled={controlsBusy}
          value={title}
          maxLength={180}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="عنوان دقیق و متناسب با قصد جست‌وجو"
        />
      </label>
      {suggestedBrief && suggestedBrief !== brief && (
        <details className="rounded-lg border border-primary/30 p-3 text-sm leading-7">
          <summary className="cursor-pointer font-medium">
            راهنمای پیشنهادی برای این پیش‌نویس
          </summary>
          <p className="break-words">{suggestedBrief}</p>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            disabled={controlsBusy}
            onClick={() => setBrief(suggestedBrief)}
          >
            جایگزینی یادداشت نگارش با این راهنما
          </button>
        </details>
      )}
      <details className="space-y-3 rounded-lg border border-base-300 p-3">
        <summary className="cursor-pointer text-sm font-medium">
          تنظیمات نگارش
        </summary>
        <label className="grid gap-1 text-sm">
          نشانی کوتاه
          <input
            className="input input-bordered w-full"
            disabled={controlsBusy}
            dir="ltr"
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            maxLength={180}
            placeholder={
              suggestedSlug || (blog ? "blog-article" : "service-page")
            }
          />
          {!targetPage && !slug && suggestedSlug && (
            <span className="text-xs text-base-content/65">
              نشانی پیشنهادی از عنوان ساخته می‌شود.
            </span>
          )}
        </label>
        {!blog && (
          <label className="grid gap-1 text-sm">
            نوع محتوا
            <select
              className="select select-bordered w-full"
              disabled={controlsBusy}
              value={kind}
              onChange={(event) =>
                setKind(event.target.value === "post" ? "post" : "page")
              }
            >
              <option value="page">مقالهٔ مرجع یا صفحهٔ سایت</option>
              <option value="post">مقالهٔ وبلاگ</option>
            </select>
          </label>
        )}
        <label className="grid gap-1 text-sm">
          قالب تخصصی نگارش
          <select
            className="select select-bordered w-full"
            value={resolveWritingProfile(kind, profile)}
            disabled={controlsBusy}
            onChange={(event) =>
              setProfile(
                typedKeys(writingProfiles).find(
                  (key) => key === event.target.value,
                ) ?? profile,
              )
            }
          >
            {Object.entries(writingProfiles)
              .filter(([, option]) => option.kind === kind)
              .map(([value, option]) => (
                <option key={value} value={value}>
                  {option.label}
                </option>
              ))}
          </select>
        </label>
        <p className="text-sm leading-7 text-base-content/70">
          {activeWritingProfile.prompt}
        </p>
        <label className="grid gap-1 text-sm">
          مخاطب، هدف و شواهد اختصاصی مقاله
          <textarea
            className="textarea textarea-bordered w-full"
            maxLength={400}
            value={brief}
            disabled={controlsBusy}
            onChange={(event) => setBrief(event.target.value)}
            placeholder="مخاطب چه نیازی دارد؟ چه تجربه یا مدرکی برای پاسخ دارید؟"
          />
          <span className="text-xs text-base-content/60">
            این یادداشت همراه زمینهٔ همین پروژه استفاده می‌شود. {brief.length}
            /۴۰۰
          </span>
        </label>
      </details>
      <div className="space-y-2 rounded-lg border border-base-300 p-3 text-sm">
        <label className="flex items-center gap-2 font-medium">
          <input
            className="checkbox checkbox-sm"
            type="checkbox"
            checked={researchWeb}
            disabled={controlsBusy}
            onChange={(e) => setResearchWeb(e.target.checked)}
          />
          تحقیق دربارهٔ رقبا و منابع تخصصی
        </label>
        {researchWeb && (
          <>
            {sharedStudy && (
              <p role="status" className="text-sm text-success">
                منابع پیلار از{" "}
                {sharedStudy.search.provider === "openai"
                  ? "جست‌وجوی وب"
                  : "رقبای پروژه"}{" "}
                آماده‌اند.
              </p>
            )}
            <p className="text-xs leading-6">
              {!sharedStudy &&
                needsSearch &&
                "جست‌وجوی وب اعتبار مصرف می‌کند. "}
              برای طراحی مقاله دست‌کم دو منبع خواندنی از سایت‌های مختلف لازم
              است. هزینهٔ طراحی و نگارش جداگانه محاسبه می‌شود.
            </p>
            <details>
              <summary className="cursor-pointer">معرفی منابع دلخواه</summary>
              <label className="mt-2 grid gap-1">
                حداکثر ۳ نشانی از سایت‌های مختلف، هر خط یک نشانی. با دو یا سه
                نشانی، جست‌وجوی وب انجام نمی‌شود.
                <textarea
                  dir="ltr"
                  className="textarea textarea-bordered w-full"
                  rows={3}
                  maxLength={6150}
                  disabled={controlsBusy}
                  value={referenceUrls}
                  onChange={(e) => setReferenceUrls(e.target.value)}
                  placeholder="https://example.org/research/article"
                />
              </label>
              {badReferences && (
                <p role="alert">
                  حداکثر سه نشانی کامل از سایت‌های متفاوت وارد کنید.
                </p>
              )}
            </details>
            {referenceUrls.trim() && (
              <label className="block">
                عبارت معادل برای منابع زبان دیگر · اختیاری
                <input
                  dir="auto"
                  className="input w-full"
                  maxLength={90}
                  disabled={controlsBusy}
                  value={referenceTranslation}
                  onChange={(ev) => setReferenceTranslation(ev.target.value)}
                />
              </label>
            )}
          </>
        )}
      </div>
      {content &&
      generation &&
      (generation.skills?.length ||
        generation.reading ||
        generation.rationale?.length) ? (
        <div className="space-y-1 text-xs text-base-content/70">
          {generation.skills?.length ? (
            <p>
              مهارت‌های سئو در این نگارش ·{" "}
              {generation.skills
                .map(
                  (name) =>
                    Object.entries(writingSkillLabels).find(
                      ([key]) => key === name,
                    )?.[1] ?? name,
                )
                .join("، ")}
            </p>
          ) : null}
          <ArticleReviewStatus review={generation.review} />
          {generation.rationale?.length ? (
            <details className="rounded-lg border border-base-300 p-2 text-sm">
              <summary className="cursor-pointer">
                چرا این پیشنهادها انتخاب شدند؟
              </summary>
              <ul className="mt-2 list-disc space-y-1 ps-5 leading-6">
                {generation.rationale.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </details>
          ) : null}
          {generation.reading && (
            <details className="rounded-lg border border-base-300 p-2">
              <summary className="cursor-pointer">
                منابع خوانده‌شده برای این پیش‌نویس (
                {generation.reading.references.length.toLocaleString("fa-IR")})
              </summary>
              {generation.reading.references.length ? (
                <ul className="mt-2 space-y-3">
                  {generation.reading.references.map((s) => (
                    <li key={s.url}>
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="link"
                      >
                        {s.title}
                      </a>{" "}
                      {s.commercial && (
                        <span className="badge badge-sm">منبع تجاری</span>
                      )}{" "}
                      · {s.reason}
                      <p className="mt-1 leading-6">{s.excerpt}</p>
                      {s.structure &&
                        (s.structure.headings.length > 0 ||
                          s.structure.formats.length > 0) && (
                          <details className="mt-1">
                            <summary className="cursor-pointer">
                              ساختار این منبع
                            </summary>
                            <p>{s.structure.formats.join("، ")}</p>
                            <ul className="list-disc ps-4">
                              {s.structure.headings.map((h) => (
                                <li key={h}>{h}</li>
                              ))}
                            </ul>
                          </details>
                        )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>
                  متن قابل استفاده‌ای پیدا نشد. نگارش بدون گزیدهٔ مرجع انجام شد.
                </p>
              )}
            </details>
          )}
        </div>
      ) : null}
    </>
  );
}
