import { QueueDraftReview } from "./QueueDraftReview";
import { Link } from "@tanstack/react-router";
import { Eye, FilePenLine, PackageOpen } from "lucide-react";
import { WritingPagePicker } from "./WritingPagePicker";
import { ContentEditorHeader } from "@/client/features/content/ContentEditorHeader";
import { BrandBrain } from "./BrandBrain";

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
        <nav
          aria-label="بخش‌های نگارش مقاله"
          className="grid grid-cols-3 gap-1 rounded-xl border border-base-300 bg-base-200/50 p-1 text-sm"
        >
          <a
            href="#article-form"
            className="flex flex-col items-center justify-center gap-1 text-center min-h-12 rounded-lg p-1 text-xs font-medium hover:bg-base-100 hover:text-primary @lg:flex-row @lg:gap-2 @lg:text-sm"
          >
            <FilePenLine size={15} aria-hidden="true" /> موضوع و نگارش
          </a>
          <a
            href="#article-preview"
            className="flex flex-col items-center justify-center gap-1 text-center min-h-12 rounded-lg p-1 text-xs font-medium hover:bg-base-100 hover:text-primary @lg:flex-row @lg:gap-2 @lg:text-sm"
          >
            <Eye size={15} aria-hidden="true" /> بازبینی پیش‌نویس
          </a>
          <a
            href="#article-delivery"
            className="flex flex-col items-center justify-center gap-1 text-center min-h-12 rounded-lg p-1 text-xs font-medium hover:bg-base-100 hover:text-primary @lg:flex-row @lg:gap-2 @lg:text-sm"
          >
            <PackageOpen size={15} aria-hidden="true" /> خروجی و ارسال
          </a>
        </nav>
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
            <EditorDraftControls {...editor} />
          </section>
          <EditorPublishing {...editor} />
        </div>
      </div>
    </main>
  );
}
