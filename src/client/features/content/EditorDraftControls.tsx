import { goalsFor } from "./WritingControls";
import { MAX_ARTICLE_OUTLINE_LENGTH } from "@/shared/samMessageInput";
import { ArticleGenerationStatus } from "./ArticleGenerationStatus";
import { ArticleResearchSummary } from "@/client/features/content/ArticleResearchSummary";
import { ArticleClusterSummary } from "./ArticleClusterSummary";
import { ResearchBrief } from "./ResearchBrief";
import { ArticlePreferences } from "./ArticlePreferences";
import { ArticleTextEditor } from "./ArticleTextEditor";
import { confirmArticleReplacement } from "./confirmArticleReplacement";
import { ArticleCompetitionPanel } from "./ArticleCompetitionPanel";
import { getStandardErrorMessage } from "@/client/lib/error-messages";

import type { ProjectEditorState } from "./useProjectEditor";
function EditorResearchStatus({
  projectId,
  targetPage,
  researchWeb,
  topic,
  topicKey,
  topicReview,
  draftCheck,
  drafts,
  scope,
  setScope,
  setApproval,
  setMergeSource,
  review,
  research,
  matchingPages,
  researchProgress,
  generationStage,
  unavailableSerpTopic,
  domain,
  needsSearch,
  coverageMatches,
  signature,
  approved,
  merge,
  coverageStatus,
  sharedStudy,
  ready,
  generate,
  controlsBusy,
}: ProjectEditorState) {
  return (
    <>
      {topicReview.isError &&
        topicReview.variables?.refresh &&
        topicReview.variables.key === topicKey && (
          <p role="alert" className="text-sm text-error">
            {getStandardErrorMessage(
              topicReview.error,
              "بررسی موضوع انجام نشد. دوباره تلاش کنید.",
            )}
          </p>
        )}
      {review?.coverage &&
        !targetPage &&
        !drafts.length &&
        coverageMatches.length === 0 &&
        matchingPages.length === 0 && (
          <p
            role="status"
            className="rounded-lg border border-base-300 p-3 text-sm"
          >
            {review.coverage.checked
              ? "در منابع بررسی‌شده صفحهٔ هم‌موضوع پیدا نشد. می‌توانید پیش‌نویس را آماده کنید."
              : "پوشش موضوع هنوز قابل تأیید نیست. منابع بررسی را ببینید و دوباره تلاش کنید."}
          </p>
        )}
      <ArticleGenerationStatus
        preparing={!ready}
        pending={generate.isPending}
        success={generate.isSuccess && !!generate.data}
        error={generate.error}
        stage={generationStage}
        research={researchProgress}
        serpStep={needsSearch && !sharedStudy && !ready}
        referenceStep={researchWeb}
      />
      {needsSearch &&
        !generate.isPending &&
        unavailableSerpTopic === topicKey && (
          <p role="status" className="text-sm text-base-content/70">
            نتیجهٔ مفیدی پیدا نشد. منابع دلخواه را بررسی کنید.
          </p>
        )}
      {review && (
        <ArticleCompetitionPanel
          projectId={projectId}
          keyword={topic.keyword}
          target={targetPage}
          busy={controlsBusy}
          coverage={review.coverage}
          domain={domain}
          pages={coverageMatches}
          drafts={drafts}
          scope={scope}
          setScope={(value) => {
            setScope(value);
            setApproval("");
          }}
          approved={approved}
          approve={() => setApproval(signature)}
          merge={merge}
          setMerge={(url) => setMergeSource({ key: topicKey, url })}
        />
      )}
      {draftCheck?.key === topicKey && draftCheck.failed && (
        <p role="status">بررسی پیش‌نویس‌های این مرورگر در دسترس نبود.</p>
      )}
      <details
        id="article-evidence"
        key={review?.key ?? "not-reviewed"}
        className="scroll-mt-4 rounded-lg border border-base-300 p-3"
      >
        <summary className="cursor-pointer text-sm font-medium">
          صفحات مرتبط و دلیل پیشنهادها
        </summary>
        <ArticleClusterSummary evidence={research} />
        {research && (
          <ArticleResearchSummary
            evidence={research}
            coverageStatus={approved ? "distinct" : coverageStatus}
          />
        )}
      </details>
    </>
  );
}
export function EditorDraftControls(editor: ProjectEditorState) {
  const {
    projectId,
    brain,
    researchWeb,
    storageError,
    brief,
    keyword,
    content,
    setContent,
    draftStructure,
    activeWritingProfile,
    topic,
    canReviewTopic,
    topicReview,
    review,
    research,
    canGenerateFromReview,
    setProposal,
    ready,
    generate,
    save,
    linkedDraft,
    reviewTopic,
    controlsBusy,
  } = editor;
  return (
    <>
      {ready && canGenerateFromReview && (
        <section className="space-y-3 rounded-xl border border-primary/30 bg-base-200/40 p-3 text-sm leading-6">
          <strong>۴ · بازبینی پژوهش و طرح {activeWritingProfile.label}</strong>
          {ready.reading && !ready.synthesized && (
            <p>طرح هوشمند آماده نشد. طرح پایه را با گزیده‌ها اصلاح کنید.</p>
          )}
          {ready.reading && (
            <p>
              منابع خوانده‌شده بر اساس زبان غالب گزیده · فارسی{" "}
              {ready.reading.references
                .filter((r) => r.language === "fa")
                .length.toLocaleString("fa-IR")}{" "}
              · انگلیسی{" "}
              {ready.reading.references
                .filter((r) => r.language === "en")
                .length.toLocaleString("fa-IR")}
            </p>
          )}
          {ready.reading && (
            <ResearchBrief
              projectId={projectId}
              keyword={topic.keyword}
              reading={ready.reading}
              provider={ready.provider}
            />
          )}
          {ready.reading?.references.map((r) => (
            <details
              key={r.url}
              className="rounded-lg border border-base-300 p-2"
            >
              <summary className="cursor-pointer break-words">
                {r.title || new URL(r.url).hostname}
              </summary>
              <a
                className="link link-primary"
                href={r.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {new URL(r.url).hostname}
              </a>
              <p>{r.reason}</p>
              <p className="break-words">{r.excerpt.slice(0, 420)}</p>
            </details>
          ))}
          <ul className="list-inside list-disc">
            {ready.plan.summary.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <label className="block">
            طرح قابل ویرایش و دعوت به اقدام
            <textarea
              className="textarea mt-1 w-full"
              rows={6}
              disabled={controlsBusy}
              maxLength={MAX_ARTICLE_OUTLINE_LENGTH}
              value={ready.outline}
              onChange={(e) =>
                setProposal({ ...ready, outline: e.target.value })
              }
            />
          </label>
        </section>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={
            canGenerateFromReview ? "btn btn-outline" : "btn btn-primary"
          }
          disabled={!canReviewTopic || controlsBusy || !brain.data}
          onClick={reviewTopic}
        >
          {topicReview.isPending && !generate.isPending
            ? "در حال بررسی موضوع…"
            : review
              ? "بررسی دوبارهٔ موضوع"
              : "بررسی موضوع"}
        </button>
        {canGenerateFromReview && (
          <button
            type="button"
            className="btn btn-primary"
            disabled={
              !canReviewTopic ||
              controlsBusy ||
              !brain.data ||
              (ready && !ready.outline.trim())
            }
            onClick={() => {
              if (!ready || confirmArticleReplacement(content))
                generate.mutate();
            }}
          >
            {generate.isPending
              ? ready
                ? "در حال نگارش…"
                : "در حال آماده‌سازی طرح…"
              : ready
                ? "۵ · تأیید طرح و نگارش"
                : researchWeb
                  ? editor.selectedReferences.length >= 2
                    ? "۳ · ساخت طرح با منابع انتخاب‌شده"
                    : "۳ · تحقیق و ساخت طرح"
                  : "۳ · ساخت طرح با اطلاعات پروژه"}
          </button>
        )}
      </div>
      <EditorResearchStatus {...editor} />
      <ArticlePreferences key={projectId} projectId={projectId} />
      {linkedDraft.map((change) => (
        <div
          key={change.start}
          className="space-y-2 border-s-2 border-primary ps-3 text-sm break-words"
        >
          <p>پیوند داخلی روی «{change.before}»</p>
          <p>
            {content
              .slice(Math.max(0, change.start - 55), change.start)
              .replace(/<[^>]*>/g, "")}
            <a
              className="link link-primary"
              target="_blank"
              rel="noreferrer"
              href={change.url?.replaceAll("&amp;", "&")}
            >
              {change.before}
            </a>
            {content.slice(change.end, change.end + 55).replace(/<[^>]*>/g, "")}
          </p>
          <button
            type="button"
            className="btn btn-outline min-h-11"
            disabled={controlsBusy}
            onClick={() =>
              setContent((current) =>
                current === content
                  ? current.slice(0, change.start) +
                    change.after +
                    current.slice(change.end)
                  : current,
              )
            }
          >
            تأیید پیوند در پیش‌نویس
          </button>
        </div>
      ))}
      <ArticleTextEditor
        value={content}
        onChange={setContent}
        disabled={generate.isPending || save.isPending}
        guidance={{
          keyword,
          profile: activeWritingProfile.label,
          brief,
          template: activeWritingProfile.outline,
          targetWords: goalsFor(editor).minWords,
          maxWords: goalsFor(editor).maxWords,
          structure: draftStructure,
          links:
            editor.settings.links === "off"
              ? []
              : (research?.internalLinks ?? []),
        }}
      />
      {storageError && (
        <p
          role="alert"
          className="rounded-lg border border-warning/50 p-3 text-sm"
        >
          ذخیرهٔ خودکار روی این دستگاه انجام نشد. پیش از بستن صفحه، متن را کپی
          کنید یا خروجی JSON بگیرید.
        </p>
      )}
      <p className="text-xs text-base-content/60">
        پیش‌نویس به‌صورت خودکار در همین مرورگر ذخیره می‌شود.
      </p>
    </>
  );
}
