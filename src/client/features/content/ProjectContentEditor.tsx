import { writingSkillLabels } from "@/shared/writingProfiles";
import {
  writingProfiles,
  resolveWritingProfile,
  type WritingProfile,
} from "@/shared/writingProfiles";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Eye, FilePenLine, PackageOpen } from "lucide-react";
import { ArticleGenerationStatus } from "./ArticleGenerationStatus";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ArticleResearchSummary } from "@/client/features/content/ArticleResearchSummary";
import { useSamAccess } from "@/client/features/sam/useSamAccess";
import { ArticleClusterSummary } from "./ArticleClusterSummary";
import { WritingPagePicker } from "./WritingPagePicker";
import { ArticlePreview } from "@/client/features/content/ArticlePreview";
import { ArticleTextEditor } from "./ArticleTextEditor";
import { confirmArticleReplacement } from "./confirmArticleReplacement";
import { ArticleMediaPanel } from "@/client/features/content/ArticleMediaPanel";
import { useArticleDraft } from "@/client/features/content/useArticleDraft";
import { ContentEditorHeader } from "@/client/features/content/ContentEditorHeader";
import { buildArticlePrompt } from "@/client/features/content/buildArticlePrompt";
import { requireGeneratedArticle } from "@/client/features/content/articleChatUtils";
import {
  checkTopicCoverage,
  researchContentTarget,
} from "@/serverFunctions/contentResearch";
import { getSerpAnalysis } from "@/serverFunctions/keywords";
import { useProjectMarket } from "@/client/features/projects/useProjectMarket";
import { sameSitePage } from "@/shared/contentClusters";
import {
  ARTICLE_MIN_SECTIONS,
  ARTICLE_MIN_WORDS,
  inspectArticleDraft,
  suggestArticleSlug,
} from "@/shared/articleDraft";
import { findOwnSearchResults } from "@/shared/articleSearchEvidence";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { createSamSession } from "@/serverFunctions/sam";
import { sendSamVercelMessage } from "@/serverFunctions/samVercel";
import {
  getWordPressStatus,
  saveWordPressDraft,
} from "@/serverFunctions/wordpress";

export function ProjectContentEditor({
  projectId,
  targetPage,
  suggestedTitle,
  suggestedKeyword,
  suggestedBrief,
  blog = false,
  draftId,
}: {
  projectId: string;
  targetPage?: string;
  suggestedTitle?: string;
  suggestedKeyword?: string;
  suggestedBrief?: string;
  blog?: boolean;
  draftId?: string;
}) {
  const project = useProjectMarket(projectId);
  const sam = useSamAccess(projectId);
  const queryClient = useQueryClient();
  const {
    storageError,
    generation,
    setGeneration,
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
    setContent,
    kind: savedKind,
    setKind,
    image,
    setImage,
  } = useArticleDraft(
    projectId,
    targetPage,
    suggestedTitle,
    blog,
    draftId,
    suggestedKeyword,
    suggestedBrief,
  );
  const kind = blog ? "post" : savedKind;
  useEffect(() => {
    if (blog) return;
    const key = `openseo-article-import-${projectId}`;
    try {
      const imported = sessionStorage.getItem(key);
      if (!imported) return;
      sessionStorage.removeItem(key);
      setContent(imported);
      setGeneration(undefined);
    } catch {
      // Restricted browser storage must not prevent manual article editing.
    }
  }, [projectId, blog, setContent, setGeneration]);
  const topic = {
    projectId,
    keyword: keyword.trim(),
    title: title.trim(),
    targetPage,
  };
  const topicKey = JSON.stringify(topic);
  const canReviewTopic = topic.keyword.length >= 2 && topic.title.length >= 5;
  const suggestedSlug = suggestArticleSlug(title);
  const draftSlug = slug.trim() || suggestedSlug;
  const topicReview = useMutation({
    mutationFn: ({ refresh }: { refresh: boolean; key: string }) =>
      queryClient.fetchQuery({
        queryKey: ["articleTopicReview", topic],
        staleTime: refresh ? 0 : 5 * 60 * 1000,
        queryFn: async () => {
          const [evidence, coverage] = await Promise.all([
            researchContentTarget({ data: topic }),
            targetPage ? null : checkTopicCoverage({ data: topic }),
          ]);
          return { key: topicKey, evidence, coverage };
        },
      }),
  });
  const review =
    topicReview.data?.key === topicKey ? topicReview.data : undefined;
  const research = review?.evidence;
  const matchingPages = research?.pages ?? [];
  const wordpress = useQuery({
    queryKey: ["wordpress-connection", projectId],
    queryFn: () => getWordPressStatus({ data: { projectId } }),
  });

  const [generationStage, setGenerationStage] = useState("بررسی شواهد");
  const [serpOverlap, setSerpOverlap] = useState<{
    key: string;
    pages: { title: string; url: string }[];
  }>();
  const [unavailableSerpTopic, setUnavailableSerpTopic] = useState<string>();
  const topicMatches = review?.coverage?.pages ?? [];
  const coverageMatches = [
    ...new Map(
      [
        ...topicMatches,
        ...(serpOverlap?.key === topicKey ? serpOverlap.pages : []),
      ].map((page) => [page.url, page]),
    ).values(),
  ];
  const coverageStatus =
    coverageMatches.length || matchingPages.length
      ? "matches"
      : review?.coverage?.checked
        ? "clear"
        : "incomplete";
  const canGenerateFromReview = Boolean(
    review && (targetPage || coverageStatus === "clear"),
  );
  const generate = useMutation({
    mutationFn: async (withoutLiveSerp: boolean) => {
      setGenerationStage("بررسی شواهد");
      const { evidence, coverage } = await topicReview.mutateAsync({
        refresh: false,
        key: topicKey,
      });
      let serp: Awaited<ReturnType<typeof getSerpAnalysis>>["items"] = [];
      if (!targetPage) {
        if (coverage?.pages.length || evidence.pages.length)
          throw new Error(
            "صفحهٔ مرتبطی پیدا شد؛ پیش از ایجاد مقالهٔ جدید، صفحه‌های زیر را بررسی کنید.",
          );
        if (!coverage?.checked)
          throw new Error(
            "بررسی صفحات سایت کامل نشد. پس از برقراری دسترسی، بررسی و نگارش را دوباره اجرا کنید.",
          );
        if (kind === "post" && !withoutLiveSerp) {
          setGenerationStage("بررسی نتایج گوگل");
          try {
            const results = await getSerpAnalysis({
              data: { projectId, keyword: topic.keyword, depth: 20 },
            });
            serp = results.items.filter((item) =>
              /^https?:\/\//i.test(item.url),
            );
            if (!serp.length)
              throw new Error("نتیجهٔ قابل بررسی از گوگل دریافت نشد.");
            setUnavailableSerpTopic(undefined);
          } catch (error) {
            setUnavailableSerpTopic(topicKey);
            throw error;
          }
          const ownResults = findOwnSearchResults(serp, project?.domain ?? "");
          setSerpOverlap({ key: topicKey, pages: ownResults });
          if (ownResults.length) {
            throw new Error(
              "این سایت برای کلمهٔ هدف در نتایج گوگل دیده شد؛ ابتدا صفحهٔ موجود را بررسی کنید.",
            );
          }
        }
      }
      setGenerationStage("ساخت نشست SAM");
      const session = await createSamSession({ data: { projectId } });
      setGenerationStage("نگارش با SAM");
      const result = await sendSamVercelMessage({
        data: {
          projectId,
          sessionId: session.id,
          article: true,
          articleProfile: resolveWritingProfile(kind, profile),
          text: buildArticlePrompt(
            keyword,
            title,
            evidence,
            kind,
            profile,
            brief,
            serp,
          ),
        },
      });
      return {
        content: requireGeneratedArticle(
          result.assistantMessage.content,
          result.finishReason,
        ),
        generation: result.generation,
      };
    },
    onSuccess: ({ content: generatedContent, generation: generatedBy }) => {
      setContent(generatedContent);
      setGeneration(generatedBy);
    },
  });
  const save = useMutation({
    mutationFn: () =>
      saveWordPressDraft({
        data: {
          projectId,
          title: topic.title,
          slug: draftSlug,
          content,
          kind,
          keyword: keyword.trim(),
        },
      }),
  });
  const canWrite = wordpress.data?.canManage === true;
  // A generated local draft is not clearance to create another CMS item.
  // Saving requires a current duplicate check with no matching content.
  const canCreateNewDraft =
    !targetPage &&
    canWrite &&
    review?.coverage?.checked &&
    research?.wordpressChecked &&
    coverageMatches.length === 0 &&
    matchingPages.length === 0;
  const draftStructure = useMemo(() => inspectArticleDraft(content), [content]);
  const draftMeetsMinimum =
    draftStructure.supportedHtml &&
    draftStructure.wordCount >= ARTICLE_MIN_WORDS &&
    draftStructure.distinctSections >= ARTICLE_MIN_SECTIONS;
  const validSlug = /^[\p{L}\p{N}-]{2,180}$/u.test(draftSlug);
  const controlsBusy =
    generate.isPending || topicReview.isPending || save.isPending;

  return (
    <main className="h-full overflow-auto p-4 md:p-7" dir="rtl">
      <div className="mx-auto max-w-6xl space-y-5">
        <ContentEditorHeader
          projectId={projectId}
          targetPage={targetPage}
          blog={blog}
        />
        <Link
          className="btn btn-sm btn-outline"
          to="/p/$projectId/content"
          params={{ projectId }}
          search={{ mode: blog ? "article" : "page" }}
        >
          <ArrowRight size={16} aria-hidden="true" /> بازگشت به مقالات و صفحات
          خدمات
        </Link>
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
          className="flex flex-wrap gap-2 rounded-xl border border-base-300 bg-base-200/50 p-2 text-sm"
        >
          <a href="#article-form" className="btn btn-sm btn-outline">
            <FilePenLine size={15} aria-hidden="true" /> موضوع و نگارش
          </a>
          <a href="#article-preview" className="btn btn-sm btn-outline">
            <Eye size={15} aria-hidden="true" /> بازبینی پیش‌نویس
          </a>
          <a href="#article-delivery" className="btn btn-sm btn-outline">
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
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section
            id="article-form"
            className="min-w-0 scroll-mt-4 space-y-3 rounded-xl border border-base-300 p-4"
          >
            <h2 className="text-lg font-semibold">موضوع پیش‌نویس</h2>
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
                    setProfile(event.target.value as WritingProfile)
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
                {writingProfiles[resolveWritingProfile(kind, profile)].prompt}
              </p>
              <label className="grid gap-1 text-sm">
                مخاطب، هدف و شواهد اختصاصی مقاله
                <textarea
                  className="textarea textarea-bordered w-full"
                  maxLength={400}
                  value={brief}
                  disabled={controlsBusy}
                  onChange={(event) => setBrief(event.target.value)}
                  placeholder="مخاطب چه کسی است؟ چه چیزی باید یاد بگیرد یا تصمیم بگیرد؟ چه اطلاعات یا تجربهٔ مستندی دارید؟"
                />
                <span className="text-xs text-base-content/60">
                  این یادداشت همراه زمینهٔ همین پروژه استفاده می‌شود.{" "}
                  {brief.length}/۴۰۰
                </span>
              </label>
              {sam.configuredModel && (
                <p className="text-xs text-base-content/70">
                  مدل نگارش بعدی <bdi>{sam.configuredModel.model}</bdi>
                </p>
              )}
            </details>
            <p className="text-sm leading-6 text-base-content/75">
              نویسنده با مهارت‌های سئو، هدف جست‌وجو، قالب انتخابی و شواهد همین
              پروژه را در پیش‌نویس لحاظ می‌کند.
            </p>
            {content && generation && (
              <div className="space-y-1 text-xs text-base-content/70">
                <p>
                  مدل آخرین نگارش <bdi>{generation.model}</bdi>
                </p>
                {generation.skills?.length ? (
                  <p>
                    مهارت‌های ارسال‌شده به مدل در این نگارش ·{" "}
                    {generation.skills
                      .map(
                        (name) =>
                          writingSkillLabels[
                            name as keyof typeof writingSkillLabels
                          ] ?? name,
                      )
                      .join("، ")}
                  </p>
                ) : null}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={
                  canGenerateFromReview ? "btn btn-outline" : "btn btn-primary"
                }
                disabled={!canReviewTopic || controlsBusy}
                onClick={() =>
                  topicReview.mutate({ refresh: true, key: topicKey })
                }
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
                  disabled={!canReviewTopic || controlsBusy}
                  onClick={() => {
                    if (confirmArticleReplacement(content))
                      generate.mutate(false);
                  }}
                >
                  {generate.isPending
                    ? "در حال بررسی و نگارش…"
                    : content.trim()
                      ? "نگارش مجدد با SAM"
                      : targetPage
                        ? "نگارش بهبود صفحه با SAM"
                        : "تولید پیش‌نویس با SAM"}
                </button>
              )}
            </div>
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
              pending={generate.isPending}
              success={generate.isSuccess}
              error={generate.error}
              stage={generationStage}
              serpStep={kind === "post" && !targetPage && !generate.variables}
            />
            {kind === "post" &&
              !targetPage &&
              unavailableSerpTopic === topicKey &&
              coverageStatus === "clear" && (
                <div className="space-y-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
                  <p>
                    نتایج زندهٔ گوگل در دسترس نبود. برای ادامه می‌توانید از
                    شواهد همین پروژه استفاده کنید؛ قصد جست‌وجو در نتایج زنده
                    هنوز تأیید نشده است.
                  </p>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={controlsBusy}
                    onClick={() => {
                      if (confirmArticleReplacement(content))
                        generate.mutate(true);
                    }}
                  >
                    نگارش با داده‌های پروژه
                  </button>
                </div>
              )}
            {kind === "post" && !targetPage && (
              <p className="text-xs text-base-content/70">
                برای نگارش، نتایج گوگل نیز بررسی می‌شود و ممکن است اعتبار مصرف
                کند.
              </p>
            )}
            {coverageMatches.length > 0 && (
              <div
                role="status"
                className="space-y-3 rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm leading-7"
              >
                <div>
                  <p className="font-semibold">
                    احتمال هم‌پوشانی با محتوای سایت
                  </p>
                  <p>
                    برای جلوگیری از هدف‌گیری تکراری، ابتدا صفحه‌های زیر را بررسی
                    کنید. تطابق کلمات به‌تنهایی به معنی یکسان‌بودن قصد جست‌وجو
                    نیست.
                  </p>
                </div>
                <ul className="space-y-2">
                  {coverageMatches.map((page) => (
                    <li
                      key={page.url}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-base-100 p-3"
                    >
                      {project?.domain &&
                      sameSitePage(page.url, project.domain) ? (
                        <>
                          <a
                            className="link break-words"
                            href={page.url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {page.title || page.url}
                          </a>
                          <Link
                            className="btn btn-sm btn-outline"
                            to="/p/$projectId/content"
                            params={{ projectId }}
                            search={{
                              page: page.url,
                              title: (page.title || "").slice(0, 180),
                              keyword: topic.keyword,
                            }}
                          >
                            بررسی و بهبود صفحه
                          </Link>
                        </>
                      ) : (
                        page.title || "صفحهٔ مرتبط با نشانی نامعتبر"
                      )}
                    </li>
                  ))}
                </ul>
                <p className="text-xs">
                  اگر نیاز مخاطب متفاوت است، کلمه و عنوان دقیق‌تری انتخاب کنید و
                  دوباره بررسی را انجام دهید.
                </p>
              </div>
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
                  coverageStatus={coverageStatus}
                />
              )}
            </details>
            {!targetPage &&
              matchingPages.length > 0 &&
              coverageMatches.length === 0 && (
                <div className="rounded-lg border border-warning/50 bg-warning/10 p-3 text-sm">
                  <p className="font-medium">
                    محتوای مرتبط در وردپرس پیدا شد. ابتدا همان صفحه یا نوشته را
                    بررسی کنید.
                  </p>
                  <ul className="mt-2 list-inside list-disc space-y-1">
                    {matchingPages.map((page) => (
                      <li key={`${page.kind}-${page.id}`}>
                        <a
                          href={page.link}
                          target="_blank"
                          rel="noreferrer"
                          className="link"
                        >
                          {page.title.rendered || page.link}
                        </a>{" "}
                        ({page.kind === "post" ? "نوشته" : "برگه"}،{" "}
                        {page.status})
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            <ArticleTextEditor
              value={content}
              onChange={setContent}
              disabled={generate.isPending || save.isPending}
            />
            {storageError && (
              <p
                role="alert"
                className="rounded-lg border border-warning/50 p-3 text-sm"
              >
                ذخیرهٔ خودکار روی این دستگاه انجام نشد. پیش از بستن صفحه، متن را
                کپی کنید یا خروجی JSON بگیرید.
              </p>
            )}
            <p className="text-xs text-base-content/60">
              پیش‌نویس به‌صورت خودکار در همین مرورگر ذخیره می‌شود.
            </p>
          </section>
          <div id="article-preview" className="min-w-0 scroll-mt-4">
            <ArticlePreview
              content={content}
              keyword={keyword}
              title={title}
              structure={draftStructure}
              domain={project?.domain ?? undefined}
              verifiedLinks={research?.internalLinks.map(({ url }) => url)}
              generating={generate.isPending}
              generationFailed={generate.isError}
            />
          </div>
          <section
            id="article-delivery"
            className="min-w-0 scroll-mt-4 space-y-3 rounded-xl border border-base-300 bg-base-100 p-4 sm:p-5 lg:col-span-2"
          >
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <PackageOpen
                size={20}
                className="text-primary"
                aria-hidden="true"
              />
              خروجی و ارسال
            </h2>
            <fieldset
              className="min-w-0 scroll-mt-4"
              disabled={generate.isPending || save.isPending}
            >
              <ArticleMediaPanel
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
                  setGeneration(undefined);
                  setImage(
                    article.image
                      ? {
                          ...article.image,
                          preview: article.image.url,
                          mediaType: "image/jpeg",
                          alt: article.title,
                        }
                      : null,
                  );
                }}
              />
            </fieldset>
            {targetPage ? (
              <p className="text-sm text-base-content/70">
                {
                  "متن پیشنهادی را بازبینی کنید و در ویرایشگر همان صفحهٔ وردپرس جای‌گذاری کنید. این بخش صفحهٔ تازه‌ای منتشر نمی‌کند."
                }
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
                  content.length > 20_000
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
                          content.length > 20_000
                        ? "شرایط متن برای ارسال را در بازبینی سئو ببینید. متن ارسالی باید بین ۲۰۰ تا ۲۰٬۰۰۰ نویسه باشد."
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
            {save.isError && (
              <p role="alert" className="text-error text-sm">
                ذخیره انجام نشد. اتصال و متن مقاله را بررسی کنید.
              </p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
