import { SeoOutput } from "./SeoOutput";
import { DraftRevision } from "./DraftRevision";
import { ExternalUrlCell } from "@/client/components/table/url";
import { goalsFor } from "./WritingControls";
import { PackageOpen } from "lucide-react";
import { SeoReview } from "./SeoReview";
import { ArticlePreview } from "@/client/features/content/ArticlePreview";
import { confirmArticleReplacement } from "./confirmArticleReplacement";
import { ArticleMediaPanel } from "@/client/features/content/ArticleMediaPanel";
import { getStandardErrorMessage } from "@/client/lib/error-messages";

import type { ProjectEditorState } from "./useProjectEditor";
function DraftPreview(editor: ProjectEditorState) {
  const {
    projectId,
    targetPage,
    project,
    generation,
    profile,
    keyword,
    title,
    content,
    image,
    draftStructure,
    research,
    ready,
    generate,
  } = editor;
  return (
    <>
      <div id="article-preview" className="min-w-0 scroll-mt-4">
        <ArticlePreview
          content={content}
          keyword={keyword}
          title={title}
          structure={draftStructure}
          domain={project?.domain ?? undefined}
          verifiedLinks={research?.internalLinks.map(({ url }) => url)}
          targetWords={goalsFor(editor).minWords}
          maxWords={goalsFor(editor).maxWords}
          generating={generate.isPending && !!ready}
          generationFailed={generate.isError}
        />
        <SeoReview
          projectId={projectId}
          title={title}
          structure={draftStructure}
          keyword={keyword}
          comparison={profile === "comparison"}
          evidence={research}
          references={
            ready?.reading?.references ?? generation?.reading?.references
          }
          targetPage={targetPage}
          alt={image?.alt}
        />
      </div>
    </>
  );
}
export function EditorPublishing(editor: ProjectEditorState) {
  const {
    projectId,
    targetPage,
    suggestedTitle,
    blog,
    generation,
    setGeneration,
    keyword,
    title,
    setTitle,
    content,
    setContent,
    setKind,
    image,
    setImage,
    sections,
    setSections,
    storageKey,
    kind,
    draftSlug,
    wordpress,
    generate,
    save,
    canWrite,
    canCreateNewDraft,
    draftMeetsMinimum,
    validSlug,
    controlsBusy,
  } = editor;
  return (
    <>
      <DraftPreview {...editor} />
      <SeoOutput key={storageKey} e={editor} />
      <section
        id="article-delivery"
        className="min-w-0 scroll-mt-4 space-y-3 rounded-xl border border-base-300 bg-base-100 p-2 sm:p-5 col-span-full"
      >
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <PackageOpen size={20} className="text-primary" aria-hidden="true" />
          خروجی و ارسال
        </h2>
        {targetPage && content && generation?.merge?.primary === targetPage && (
          <div className="space-y-2 rounded-lg border border-base-300 p-3 text-sm leading-7">
            <h3 className="font-semibold">چک‌لیست انتشار ادغام</h3>
            <p>
              متن را در صفحهٔ اصلی بازبینی کنید. فقط اگر قرار است منبع ادغام
              بازنشسته شود، پس از تأیید مسئول سایت این مراحل را انجام دهید.
            </p>
            <ol className="list-inside list-decimal">
              <li>
                نسخهٔ تأییدشده را در صفحهٔ اصلی منتشر کنید.{" "}
                <ExternalUrlCell value={targetPage} label={suggestedTitle} />
              </li>
              <li>
                مقصد لینک‌های داخلی به صفحهٔ دوم را به نشانی اصلی تغییر دهید.
              </li>
              <li>
                ریدایرکت ۳۰۱ از{" "}
                <ExternalUrlCell value={generation.merge.source} /> به صفحهٔ
                اصلی تنظیم کنید.
              </li>
              <li>
                بررسی کنید نشانی قدیمی مستقیماً به صفحهٔ اصلی برسد و صفحهٔ اصلی
                پاسخ ۲۰۰ بدهد.
              </li>
            </ol>
          </div>
        )}
        <fieldset
          className="min-w-0 scroll-mt-4"
          disabled={generate.isPending || save.isPending}
        >
          {editor.settings.images !== "off" && (
            <ArticleMediaPanel
              key={storageKey}
              sections={sections}
              setSections={setSections}
              projectId={projectId}
              title={title}
              keyword={keyword}
              slug={draftSlug}
              kind={kind}
              content={content}
              image={image}
              onImage={setImage}
              canUpload={canWrite && Boolean(wordpress.data?.connection)}
              onImport={(article) => {
                if (!confirmArticleReplacement(content)) return;
                setTitle(article.title);
                setKind(blog ? "post" : article.kind);
                setContent(article.content);
                setSections(
                  Object.fromEntries(
                    Object.entries(article.sections).map(([key, media]) => [
                      key,
                      {
                        ...media,
                        preview: media.url,
                        mediaType: "image/jpeg",
                        alt: media.alt ?? "",
                      },
                    ]),
                  ),
                );
                setGeneration(undefined);
                setImage(
                  article.image
                    ? {
                        ...article.image,
                        preview: article.image.url,
                        mediaType: "image/jpeg",
                        alt: article.image.alt ?? "",
                      }
                    : null,
                );
              }}
            />
          )}
        </fieldset>
        {targetPage ? (
          <p className="text-sm text-base-content/70">
            متن را بازبینی و در ویرایشگر همان صفحهٔ وردپرس جای‌گذاری کنید.
          </p>
        ) : (
          <button
            type="button"
            className="btn btn-secondary"
            disabled={
              !canCreateNewDraft ||
              !wordpress.data?.connection ||
              controlsBusy ||
              !validSlug ||
              !draftMeetsMinimum ||
              content.length < 200 ||
              content.length > 60_000
            }
            onClick={() => save.mutate()}
          >
            {save.isPending ? "در حال ذخیره…" : "ذخیرهٔ پیش‌نویس در وردپرس"}
          </button>
        )}
        {!targetPage &&
          wordpress.data?.connection &&
          canWrite &&
          !controlsBusy && (
            <p className="text-xs leading-6 text-base-content/70">
              {!canCreateNewDraft
                ? "برای ارسال، ابتدا بررسی موضوع را انجام دهید و صفحه‌های هم‌موضوع را بررسی کنید."
                : !validSlug
                  ? "نشانی کوتاه باید بین ۲ تا ۱۸۰ نویسه و شامل حرف، عدد یا خط تیره باشد."
                  : !draftMeetsMinimum ||
                      content.length < 200 ||
                      content.length > 60_000
                    ? "شرایط متن برای ارسال را در بازبینی سئو ببینید. متن ارسالی باید بین ۲۰۰ تا ۶۰٬۰۰۰ نویسه باشد."
                    : "وردپرس پیش از ذخیره، موضوع و نشانی را دوباره بررسی می‌کند."}
            </p>
          )}
        {save.isSuccess && (
          <p role="status" className="text-sm">
            {save.data.existing
              ? "محتوایی مرتبط با کلمهٔ هدف، نشانی یا عنوان وجود دارد؛ مورد تازه ساخته نشد."
              : "پیش‌نویس در وردپرس ساخته شد."}{" "}
            <a
              className="link"
              href={`${wordpress.data?.connection?.siteUrl}/wp-admin/post.php?post=${save.data.page.id}&action=edit`}
              target="_blank"
              rel="noreferrer"
            >
              ویرایش در وردپرس
            </a>
          </p>
        )}
        {save.isSuccess &&
          !save.data.existing &&
          save.data.page.status === "draft" &&
          canWrite && (
            <DraftRevision
              key={save.data.page.id + "-" + save.data.page.kind}
              projectId={editor.projectId}
              kind={save.data.page.kind ?? kind}
              id={save.data.page.id}
              title={title}
              content={content}
            />
          )}
        {save.isError && (
          <p role="alert" className="text-error text-sm">
            {getStandardErrorMessage(
              save.error,
              "ذخیره انجام نشد. اتصال و متن مقاله را بررسی کنید.",
            )}
          </p>
        )}
      </section>
    </>
  );
}
