import { QueueDraftReview } from "./QueueDraftReview";
import { Link } from "@tanstack/react-router";
import { Eye, FilePenLine, PackageOpen } from "lucide-react";
import { WritingPagePicker } from "./WritingPagePicker";
import { ContentEditorHeader } from "@/client/features/content/ContentEditorHeader";
import { BrandBrain } from "./BrandBrain";

import { LiveWriting } from "./LiveWriting";
import { pilotProject } from "@/shared/liveWriting";
import { EditorTopicFields } from "./EditorTopicFields";
import { EditorDraftControls } from "./EditorDraftControls";
import { EditorPublishing } from "./EditorPublishing";
import { useProjectEditor } from "./useProjectEditor";
export function ProjectContentEditor(
  props: Parameters<typeof useProjectEditor>[0],
) {
  const editor = useProjectEditor(props);
  const {
    projectId,
    targetPage,
    workflow,
    blog,
    brain,
    storageError,
    keyword,
    title,
    content,
    review,
    wordpress,
    reviewCoverage,
    canGenerateFromReview,
    draftMeetsMinimum,
    reviewTopic,
    controlsBusy,
  } = editor;
  return (
    <main
      className="h-full min-w-0 overflow-auto p-3 md:px-6 md:py-4"
      dir="rtl"
    >
      <div className="mx-auto @container max-w-[108rem] space-y-3 md:space-y-4">
        {workflow && (
          <QueueDraftReview
            projectId={projectId}
            workflow={workflow}
            keyword={keyword}
            title={title}
            target={targetPage}
            content={content}
            busy={controlsBusy || !brain.data || storageError}
            valid={draftMeetsMinimum}
            reviewed={
              !!review &&
              !!(targetPage || reviewCoverage?.checked) &&
              canGenerateFromReview
            }
            onResearch={reviewTopic}
          />
        )}
        <ContentEditorHeader
          projectId={projectId}
          targetPage={targetPage}
          mode={blog ? "article" : "page"}
        />
        <div className="space-y-2">
          <div className="grid gap-1 text-sm @lg:grid-cols-[minmax(0,1fr)_auto] @lg:items-center">
            <strong
              className="min-w-0 line-clamp-2 wrap-anywhere"
              title={title}
            >
              {title || keyword || "موضوع را انتخاب کنید"}
            </strong>
            <span
              className="flex items-center gap-1.5 text-xs text-base-content/80"
              role="status"
            >
              {controlsBusy ? (
                <>
                  <span className="loading loading-spinner loading-xs" />
                  در حال پردازش…
                </>
              ) : storageError ? (
                "خطای ذخیره‌سازی"
              ) : content ? (
                "پیش‌نویس برای بازبینی"
              ) : (
                "در انتظار نگارش"
              )}
            </span>
          </div>
          <nav
            aria-label="بخش‌های نگارش مقاله"
            className="grid grid-cols-3 gap-1 [&_a:focus-visible]:outline-primary rounded-xl border border-base-300 bg-base-200/50 p-1 text-sm"
          >
            <a
              href="#article-form"
              aria-current={!content ? "step" : undefined}
              className="flex flex-col items-center justify-center gap-1 text-center min-h-12 rounded-lg aria-[current=step]:bg-primary/10 aria-[current=step]:font-bold aria-[current=step]:text-primary p-1 text-xs font-medium hover:bg-base-100 hover:text-primary @lg:flex-row @lg:gap-2 @lg:text-sm"
            >
              <FilePenLine size={15} aria-hidden="true" /> موضوع و نگارش
            </a>
            <a
              href="#article-preview"
              aria-current={content ? "step" : undefined}
              className="flex flex-col items-center justify-center gap-1 text-center min-h-12 rounded-lg aria-[current=step]:bg-primary/10 aria-[current=step]:font-bold aria-[current=step]:text-primary p-1 text-xs font-medium hover:bg-base-100 hover:text-primary @lg:flex-row @lg:gap-2 @lg:text-sm"
            >
              <Eye size={15} aria-hidden="true" /> بازبینی پیش‌نویس
            </a>
            <a
              href="#article-delivery"
              className="flex flex-col items-center justify-center gap-1 text-center min-h-12 rounded-lg aria-[current=step]:bg-primary/10 aria-[current=step]:font-bold aria-[current=step]:text-primary p-1 text-xs font-medium hover:bg-base-100 hover:text-primary @lg:flex-row @lg:gap-2 @lg:text-sm"
            >
              <PackageOpen size={15} aria-hidden="true" /> خروجی و ارسال
            </a>
          </nav>
        </div>
        <BrandBrain
          key={projectId}
          projectId={projectId}
          brain={brain}
          busy={controlsBusy}
        />
        {!blog && (
          <details className="rounded-xl border border-base-300 p-4">
            <summary className="cursor-pointer font-medium">
              انتخاب صفحهٔ دیگری برای بهبود
            </summary>
            <div className="mt-3">
              <WritingPagePicker
                projectId={projectId}
                targetPage={targetPage}
              />
            </div>
          </details>
        )}
        {wordpress.isError && (
          <div role="alert" className="alert alert-warning text-sm">
            <span>
              وضعیت اتصال وردپرس دریافت نشد. پیش‌نویس را می‌توانید همین‌جا
              بنویسید.
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void wordpress.refetch()}
            >
              بررسی دوبارهٔ اتصال
            </button>
          </div>
        )}
        {!targetPage && wordpress.isSuccess && !wordpress.data?.connection && (
          <p className="alert alert-info text-sm">
            برای ارسال پیش‌نویس، مدیر پروژه باید{" "}
            <Link
              to="/p/$projectId/settings/integrations"
              params={{ projectId }}
              className="link"
            >
              وردپرس را وصل کند
            </Link>
            . نگارش داخل سایت همین حالا قابل استفاده است.
          </p>
        )}
        <div className="grid gap-4 @min-[62rem]:grid-cols-[minmax(24rem,38fr)_minmax(0,62fr)]">
          <section
            id="article-form"
            className="min-w-0 scroll-mt-4 space-y-3 rounded-xl border border-base-300 p-4"
          >
            <EditorTopicFields {...editor} />
            {editor.projectId === pilotProject &&
              editor.blog &&
              !editor.targetPage &&
              editor.canWrite && (
                <LiveWriting key={editor.storageKey} editor={editor} />
              )}
            <EditorDraftControls {...editor} />
          </section>
          <EditorPublishing {...editor} />
        </div>
      </div>
    </main>
  );
}
