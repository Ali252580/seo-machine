import { ExternalUrlCell } from "@/client/components/table/url";
import type { ExecutionRef } from "./useKeywordExecution";
import { QueueDraftReview } from "./QueueDraftReview";
import { googleIdeaBrief } from "@/shared/googleContentIdeas";
import { writingDepth, writingSkillLabels } from "@/shared/writingProfiles";
import {
  writingProfiles,
  resolveWritingProfile,
  type WritingProfile,
} from "@/shared/writingProfiles";
import { Link } from "@tanstack/react-router";
import { Eye, FilePenLine, PackageOpen } from "lucide-react";
import { MAX_ARTICLE_OUTLINE_LENGTH } from "@/shared/samMessageInput";
import { ArticleReviewStatus } from "./ArticleReviewStatus";
import { ArticleGenerationStatus } from "./ArticleGenerationStatus";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ArticleResearchSummary } from "@/client/features/content/ArticleResearchSummary";
import { ArticleClusterSummary } from "./ArticleClusterSummary";
import { WritingPagePicker } from "./WritingPagePicker";
import { draftPhotos } from "./articleMedia";
import { SeoReview } from "./SeoReview";
import { ArticlePreview } from "@/client/features/content/ArticlePreview";
import { completeArticleLinks } from "@/shared/completeArticleLinks";
import { fallbackOutline } from "./fallbackOutline";
import { planArticle } from "@/shared/planArticle";
import { ResearchBrief } from "./ResearchBrief";
import {
  recentStudy,
  distinctReferenceSites,
  searchSources,
  studySources,
  type Reading,
} from "./researchQueries";
import { researchNotes, writingSources } from "@/shared/researchDigest";
import { ArticlePreferences } from "./ArticlePreferences";
import { ArticleTextEditor } from "./ArticleTextEditor";
import { confirmArticleReplacement } from "./confirmArticleReplacement";
import { ArticleMediaPanel } from "@/client/features/content/ArticleMediaPanel";
import { useArticleDraft } from "@/client/features/content/useArticleDraft";
import { ContentEditorHeader } from "@/client/features/content/ContentEditorHeader";
import { buildArticlePrompt } from "@/client/features/content/buildArticlePrompt";
import {
  articleHtml,
  isArticleNetworkError,
  requireGeneratedArticle,
} from "@/client/features/content/articleChatUtils";
import {
  checkTopicCoverage,
  draftResearchOutline,
  readMergeSource,
  researchContentTarget,
} from "@/serverFunctions/contentResearch";
import { useProjectMarket } from "@/client/features/projects/useProjectMarket";
import { ArticleCompetitionPanel } from "./ArticleCompetitionPanel";
import { competingDrafts, reservationKey } from "./contentWorkspaceData";
import { comparisonKey, pageIdentity } from "@/shared/articleCompetition";
import {
  ARTICLE_MIN_SECTIONS,
  ARTICLE_MIN_WORDS,
  inspectArticleDraft,
  suggestArticleSlug,
} from "@/shared/articleDraft";
import { findOwnSearchResults } from "@/shared/articleSearchEvidence";
import { clusterLinkUrlKey } from "@/shared/contentClusters";
import { BrandBrain, brainNotes, useBrandBrain } from "./BrandBrain";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { createSamSession } from "@/serverFunctions/sam";
import {
  getSamVercelMessages,
  sendSamVercelMessage,
} from "@/serverFunctions/samVercel";
import {
  getWordPressStatus,
  saveWordPressDraft,
} from "@/serverFunctions/wordpress";

import type { searchArticleEvidence } from "@/serverFunctions/webResearch";
type ArticleSearchItem = Awaited<
  ReturnType<typeof searchArticleEvidence>
>["items"][number];

export function ProjectContentEditor({
  projectId,
  targetPage,
  suggestedTitle,
  suggestedKeyword,
  suggestedBrief,
  workflow,
  blog = false,
  draftId,
}: {
  projectId: string;
  targetPage?: string;
  suggestedTitle?: string;
  suggestedKeyword?: string;
  suggestedBrief?: string;
  workflow?: ExecutionRef;
  blog?: boolean;
  draftId?: string;
}) {
  const project = useProjectMarket(projectId);
  const brain = useBrandBrain(projectId);
  const brand = brainNotes(brain.data);
  const queryClient = useQueryClient();
  const {
    referenceUrls,
    setReferenceUrls,
    researchWeb,
    setResearchWeb,
    setReservedTopic,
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
    sections,
    setSections,
    storageKey,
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
  const draftStructure = useMemo(() => inspectArticleDraft(content), [content]);
  const activeWritingProfile =
    writingProfiles[resolveWritingProfile(kind, profile)];
  useEffect(() => {
    if (blog || workflow) return;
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
  }, [projectId, blog, workflow, setContent, setGeneration]);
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
            checkTopicCoverage({ data: topic }).catch((error) => {
              if (!targetPage) throw error;
              return null;
            }),
          ]);
          return { key: topicKey, evidence, coverage };
        },
      }),
  });
  const readDrafts = () =>
    competingDrafts(
      localStorage,
      projectId,
      { mode: blog ? "article" : "page", draft: draftId, page: targetPage },
      topic.keyword,
      topic.title,
    );
  const [draftCheck, setDraftCheck] = useState<{
    key: string;
    items: ReturnType<typeof readDrafts>;
    failed: boolean;
  }>();
  function refreshDrafts() {
    try {
      const items = readDrafts();
      setDraftCheck({ key: topicKey, items, failed: false });
      return items;
    } catch {
      setDraftCheck({ key: topicKey, items: [], failed: true });
      return [];
    }
  }
  const drafts = draftCheck?.key === topicKey ? draftCheck.items : [];
  const [scope, setScope] = useState("");
  const [approval, setApproval] = useState("");
  const [mergeSource, setMergeSource] = useState({ key: "", url: "" });
  const review =
    topicReview.data?.key === topicKey ? topicReview.data : undefined;
  const research = review?.evidence;
  const matchingPages = research?.pages ?? [];
  const wordpress = useQuery({
    queryKey: ["wordpress-connection", projectId],
    queryFn: () => getWordPressStatus({ data: { projectId } }),
  });

  const [researchProgress, setResearchProgress] = useState<{
    results: number;
    read: number;
    domains: number;
    action: string;
  }>();
  const [generationStage, setGenerationStage] = useState("بررسی شواهد");
  const [serpOverlap, setSerpOverlap] = useState<{
    key: string;
    pages: { title: string; url: string }[];
  }>();
  const [unavailableSerpTopic, setUnavailableSerpTopic] = useState<string>();
  const domain = project?.domain ?? "";
  const selectedReferences = [
    ...new Set(
      referenceUrls
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
  const badReferences =
    selectedReferences.length > 3 ||
    !distinctReferenceSites(selectedReferences) ||
    selectedReferences.some((s) => {
      try {
        const u = new URL(s);
        return (
          !["http:", "https:"].includes(u.protocol) ||
          !!u.username ||
          !!u.password ||
          !!u.port ||
          s.length > 2048
        );
      } catch {
        return true;
      }
    });
  const needsSearch =
    researchWeb && (!targetPage || selectedReferences.length < 2);
  const reviewCoverage = review?.coverage;
  function pageList(
    coverage: typeof reviewCoverage,
    cms: typeof matchingPages,
    serp: { title: string; url: string }[],
  ) {
    const rows = [
      ...(coverage?.pages ?? []),
      ...cms.map((p) => ({
        title: p.title.rendered.replace(/<[^>]*>/g, ""),
        url: p.link,
      })),
      ...serp,
    ];
    const safe = rows.filter((p) => {
      try {
        const u = new URL(p.url);
        return (
          ["http:", "https:"].includes(u.protocol) && !u.username && !u.password
        );
      } catch {
        return false;
      }
    });
    return [...new Map(safe.map((p) => [pageIdentity(p.url), p])).values()];
  }
  const coverageMatches = pageList(
    reviewCoverage,
    matchingPages,
    serpOverlap?.key === topicKey ? serpOverlap.pages : [],
  );
  const decisionKey = (pages: typeof coverageMatches, local: typeof drafts) =>
    comparisonKey(
      topicKey,
      pages.map((p) => p.url),
      local.map((d) =>
        JSON.stringify([d.mode, d.page, d.draft, d.keyword, d.title]),
      ),
    );
  const signature = decisionKey(coverageMatches, drafts);
  const approved = scope.trim().length >= 12 && approval === signature;
  const merge =
    mergeSource.key === topicKey &&
    coverageMatches.some((p) => p.url === mergeSource.url)
      ? mergeSource.url
      : "";
  const coverageStatus =
    coverageMatches.length || drafts.length
      ? "matches"
      : reviewCoverage?.checked
        ? "clear"
        : "incomplete";
  const canGenerateFromReview = Boolean(
    review &&
    (targetPage ||
      (reviewCoverage?.checked &&
        !drafts.some((d) => d.exact) &&
        (coverageStatus === "clear" || approved))),
  );
  const sharedStudy =
    researchWeb && !selectedReferences.length
      ? recentStudy(queryClient, projectId, topic.keyword)
      : undefined;
  const planKey = JSON.stringify([
    topicKey,
    kind,
    profile,
    brief,
    brand,
    scope,
    merge,
    researchWeb,
    selectedReferences,
  ]);
  const [proposal, setProposal] = useState<{
    key: string;
    plan: ReturnType<typeof planArticle>;
    reading?: Reading;
    outline: string;
    serp: ArticleSearchItem[];
    source?: "google" | "web";
    provider?: "openai" | "project";
    synthesized: boolean;
  }>();
  const ready = proposal?.key === planKey ? proposal : undefined;
  const generate = useMutation({
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["billing-account"] });
    },
    mutationFn: async () => {
      setUnavailableSerpTopic(undefined);
      setResearchProgress(undefined);
      setGenerationStage("بررسی شواهد");
      const { evidence, coverage } = await topicReview.mutateAsync({
        refresh: false,
        key: topicKey,
      });
      let serp: ArticleSearchItem[] = [];
      let searchSource: "google" | "web" | undefined;
      if (researchWeb && badReferences)
        throw new Error(
          "حداکثر سه نشانی کامل و عمومی وارد کنید، هر نشانی در یک خط.",
        );
      const local = refreshDrafts();
      let reviewedPages = pageList(
        coverage,
        evidence.pages,
        serpOverlap?.key === topicKey ? serpOverlap.pages : [],
      );
      const cleared = (pages: typeof reviewedPages) =>
        scope.trim().length >= 12 && approval === decisionKey(pages, local);
      if (!targetPage) {
        if (
          local.some((d) => d.exact) ||
          ((reviewedPages.length || local.length) && !cleared(reviewedPages))
        )
          throw new Error(
            "صفحهٔ مرتبطی پیدا شد؛ پیش از ایجاد مقالهٔ جدید، صفحه‌های زیر را بررسی کنید.",
          );
        if (!coverage?.checked)
          throw new Error(
            "بررسی صفحات سایت کامل نشد. پس از برقراری دسترسی، بررسی و نگارش را دوباره اجرا کنید.",
          );
      }
      const reused =
        researchWeb && !selectedReferences.length
          ? recentStudy(queryClient, projectId, topic.keyword)
          : undefined;
      if (ready) {
        serp = ready.serp;
        searchSource = ready.source;
      } else if (reused) {
        serp = reused.search.items;
        searchSource = reused.search.source;
      } else if (needsSearch) {
        setGenerationStage("جست‌وجوی منابع وب");
        const results = await searchSources(
          queryClient,
          projectId,
          topic.keyword,
        );
        searchSource = results.source;
        serp = results.items.filter((item) => /^https?:\/\//i.test(item.url));
        if (!serp.length) setUnavailableSerpTopic(topicKey);
      }
      if (searchSource && serp.length > 0) {
        const ownResults = targetPage
          ? []
          : findOwnSearchResults(serp, project?.domain ?? "");
        setSerpOverlap({
          key: topicKey,
          pages: ownResults,
        });
        reviewedPages = pageList(coverage, evidence.pages, ownResults);
        if (ownResults.length && !cleared(reviewedPages)) {
          throw new Error(
            "در جست‌وجوی این موضوع صفحه‌ای از سایت پیدا شد. ابتدا همان صفحه را بررسی کنید.",
          );
        }
      }
      let reading = ready?.reading ?? reused?.reading;
      if (
        !ready &&
        !reading &&
        researchWeb &&
        (serp.length > 0 || selectedReferences.length > 0)
      ) {
        setGenerationStage("مطالعهٔ منابع");
        reading = await studySources(
          queryClient,
          projectId,
          topic.keyword,
          serp,
          selectedReferences,
        );
      }
      if (researchWeb && (reading?.references.length ?? 0) < 2)
        throw new Error(
          "منبع کافی خوانده نشد. دو نشانی مرتبط از سایت‌های مختلف اضافه کنید یا مطالعهٔ منابع را برای نگارش با داده‌های پروژه خاموش کنید.",
        );
      const secondary =
        ready && targetPage && merge
          ? await readMergeSource({
              data: { projectId, primary: targetPage, source: merge },
            })
          : null;
      setGenerationStage("ساخت نشست SAM");
      const plan =
        ready?.plan ??
        planArticle(
          keyword,
          resolveWritingProfile(kind, profile),
          reading?.references ?? [],
          evidence.searchConsole.status === "connected"
            ? evidence.searchConsole.rows
            : [],
          reading
            ? {
                synonyms: evidence.synonyms ?? [],
                sharedSections: reading.topics.map((t) => t.term),
              }
            : evidence.synonyms,
        );
      const selectedSources = reading
        ? writingSources(reading.references, reading.topics)
        : [];
      setResearchProgress({
        results: serp.length,
        read: reading?.references.length ?? 0,
        domains: plan.headingDomains,
        action: plan.action,
      });
      if (!ready) {
        let synthesis: string | null = null;
        if (reading && reading.references.length >= 2) {
          setGenerationStage("طراحی مقاله");
          const data = {
            projectId,
            keyword: topic.keyword,
            title: topic.title,
            format: activeWritingProfile.label,
            currentPageText: evidence.existingPage?.text?.slice(0, 1800),
            brief,
            brand,
            evidence: (
              (reading.topics.length
                ? "موضوعات مشترک برای بررسی: " +
                  researchNotes(reading.topics, reading.references) +
                  "\n"
                : "") +
              googleIdeaBrief(evidence.googleIdeas, !!targetPage) +
              plan.summary.join("\n")
            ).slice(0, 1200),
            sources: selectedSources.map((r) => ({
              host: new URL(r.url).hostname,
              title: r.title,
              excerpt: r.excerpt.slice(0, 1000),
              commercial: !!r.commercial,
            })),
          };
          synthesis = await queryClient.fetchQuery({
            queryKey: ["editorialOutline", data],
            staleTime: 15 * 60_000,
            retry: false,
            queryFn: () => draftResearchOutline({ data }),
          });
        }
        const outline =
          synthesis ??
          fallbackOutline(
            topic.keyword,
            resolveWritingProfile(kind, profile),
            evidence.googleIdeas,
            !!targetPage,
            plan,
          );
        setProposal({
          key: planKey,
          reading,
          plan,
          outline,
          serp,
          source: searchSource,
          provider:
            reused?.search.provider ?? (needsSearch ? "openai" : undefined),
          synthesized: !!synthesis,
        });
        return null;
      }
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
            serp.map((item) => ({
              title: item.title,
              description:
                "description" in item ? (item.description ?? "") : "",
            })),
            secondary
              ? {
                  type: "merge",
                  source: merge,
                  text: secondary.text,
                  title: secondary.title ?? merge,
                }
              : !targetPage && cleared(reviewedPages)
                ? {
                    type: "distinct",
                    scope,
                    titles: [
                      ...reviewedPages.map((p) => p.title),
                      ...local.map((d) => d.title),
                    ],
                  }
                : undefined,
            selectedSources,
            searchSource,
            draftStructure.outline,
            plan,
            { brand, outline: ready.outline },
          ),
        },
      }).catch(async (error: unknown) => {
        if (!isArticleNetworkError(error)) throw error;
        // This is a new session for this article. Recover a saved reply
        // without sending a second generation request.
        const messages = await getSamVercelMessages({
          data: { projectId, sessionId: session.id },
          signal: AbortSignal.timeout(6000),
        }).catch(() => null);
        const reply = messages?.find((message) => message.role === "assistant");
        if (!reply || !articleHtml(reply.content)) throw error;
        return {
          assistantMessage: reply,
          finishReason: undefined,
          generation: { skills: undefined, review: undefined },
        };
      });
      const excludedLinks = new Set(
        [targetPage, merge].map((url) => url && clusterLinkUrlKey(url)),
      );
      const verifiedLinks = (evidence.internalLinks ?? [])
        .map(({ url }) => url)
        .filter((url) => !excludedLinks.has(clusterLinkUrlKey(url)));
      return {
        content: completeArticleLinks(
          requireGeneratedArticle(
            result.assistantMessage.content,
            result.finishReason,
            verifiedLinks,
          ),
          evidence.internalLinks ?? [],
          domain,
          [targetPage ?? "", merge],
        ),
        generation: {
          skills: result.generation.skills,
          review: result.generation.review,
          rationale: plan.summary,
          ...(reading && { reading }),
          ...(secondary &&
            targetPage && { merge: { source: merge, primary: targetPage } }),
        },
      };
    },
    onSuccess: (output) => {
      if (!output) return;
      const { content: generatedContent, generation: generatedBy } = output;
      setContent(generatedContent);
      setGeneration(generatedBy);
    },
  });
  const save = useMutation({
    mutationFn: () => {
      const current = refreshDrafts();
      if (
        current.some((d) => d.exact) ||
        (current.length && approval !== decisionKey(coverageMatches, current))
      )
        throw new Error("پیش‌نویس مشابهی پیدا شد. موضوع را دوباره بررسی کنید.");
      return saveWordPressDraft({
        data: {
          projectId,
          title: topic.title,
          slug: draftSlug,
          content,
          photos: draftPhotos(content, image, sections),
          kind,
          keyword: keyword.trim(),
          ...(approved && {
            reviewedLinks: matchingPages.map((p) => p.link),
            distinctScope: scope.trim(),
          }),
        },
      });
    },
  });
  const canWrite = wordpress.data?.canManage === true;
  // A generated local draft is not clearance to create another CMS item.
  // The CMS also rechecks current matches, titles and slugs before writing.
  const canCreateNewDraft =
    !targetPage &&
    canWrite &&
    review?.coverage?.checked &&
    research?.wordpressChecked &&
    !drafts.some((d) => d.exact) &&
    (coverageStatus === "clear" || approved);
  const draftMeetsMinimum =
    draftStructure.supportedHtml &&
    draftStructure.wordCount >= ARTICLE_MIN_WORDS &&
    draftStructure.distinctSections >= ARTICLE_MIN_SECTIONS;
  const validSlug = /^[\p{L}\p{N}-]{2,180}$/u.test(draftSlug);
  const linkedDraft = useMemo(
    () =>
      completeArticleLinks(content, research?.internalLinks ?? [], domain, [
        targetPage ?? "",
        merge,
        generation?.merge?.source ?? "",
      ]),
    [
      content,
      research?.internalLinks,
      domain,
      targetPage,
      merge,
      generation?.merge?.source,
    ],
  );
  const reviewTopic = () => {
    const competing = refreshDrafts();
    if (!targetPage && !competing.some((d) => d.exact))
      setReservedTopic(reservationKey(keyword, title));
    setApproval("");
    setProposal(undefined);
    setSerpOverlap(undefined);
    topicReview.mutate({ refresh: true, key: topicKey });
  };
  const controlsBusy =
    generate.isPending || topicReview.isPending || save.isPending;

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
                  این یادداشت همراه زمینهٔ همین پروژه استفاده می‌شود.{" "}
                  {brief.length}/۴۰۰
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
                    برای طراحی مقاله دست‌کم دو منبع خواندنی از سایت‌های مختلف
                    لازم است. هزینهٔ طراحی و نگارش جداگانه محاسبه می‌شود.
                  </p>
                  <details>
                    <summary className="cursor-pointer">
                      معرفی منابع دلخواه
                    </summary>
                    <label className="mt-2 grid gap-1">
                      حداکثر ۳ نشانی از سایت‌های مختلف، هر خط یک نشانی.{" "}
                      {targetPage &&
                        "با دو یا سه نشانی، جست‌وجوی تازه انجام نمی‌شود."}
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
                          writingSkillLabels[
                            name as keyof typeof writingSkillLabels
                          ] ?? name,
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
                      {generation.reading.references.length.toLocaleString(
                        "fa-IR",
                      )}
                      )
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
                        متن قابل استفاده‌ای پیدا نشد. نگارش بدون گزیدهٔ مرجع
                        انجام شد.
                      </p>
                    )}
                  </details>
                )}
              </div>
            ) : null}

            {ready && canGenerateFromReview && (
              <section className="space-y-3 rounded-xl border border-primary/30 bg-base-200/40 p-3 text-sm leading-6">
                <strong>
                  ۴ · بازبینی پژوهش و طرح {activeWritingProfile.label}
                </strong>
                {ready.reading && !ready.synthesized && (
                  <p>
                    طرح هوشمند آماده نشد. طرح پایه را با گزیده‌ها اصلاح کنید.
                  </p>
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
                        ? "۳ · تحقیق و ساخت طرح"
                        : "۳ · ساخت طرح با اطلاعات پروژه"}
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
            <ArticlePreferences key={projectId} projectId={projectId} />
            {linkedDraft !== content && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={controlsBusy}
                onClick={() => setContent(linkedDraft)}
              >
                تکمیل لینک‌های داخلی
              </button>
            )}
            <ArticleTextEditor
              value={content}
              onChange={setContent}
              disabled={generate.isPending || save.isPending}
              guidance={{
                keyword,
                profile: activeWritingProfile.label,
                brief,
                template: activeWritingProfile.outline,
                targetWords: writingDepth[kind].minWords,
                structure: draftStructure,
                links: research?.internalLinks ?? [],
              }}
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
              targetWords={
                generation?.skills?.length
                  ? writingDepth[kind].minWords
                  : undefined
              }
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
          <section
            id="article-delivery"
            className="min-w-0 scroll-mt-4 space-y-3 rounded-xl border border-base-300 bg-base-100 p-4 sm:p-5 col-span-full"
          >
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <PackageOpen
                size={20}
                className="text-primary"
                aria-hidden="true"
              />
              خروجی و ارسال
            </h2>
            {targetPage &&
              content &&
              generation?.merge?.primary === targetPage && (
                <div className="space-y-2 rounded-lg border border-base-300 p-3 text-sm leading-7">
                  <h3 className="font-semibold">چک‌لیست انتشار ادغام</h3>
                  <p>
                    متن را در صفحهٔ اصلی بازبینی کنید. فقط اگر قرار است منبع
                    ادغام بازنشسته شود، پس از تأیید مسئول سایت این مراحل را
                    انجام دهید.
                  </p>
                  <ol className="list-inside list-decimal">
                    <li>
                      نسخهٔ تأییدشده را در صفحهٔ اصلی منتشر کنید.{" "}
                      <ExternalUrlCell
                        value={targetPage}
                        label={suggestedTitle}
                      />
                    </li>
                    <li>
                      مقصد لینک‌های داخلی به صفحهٔ دوم را به نشانی اصلی تغییر
                      دهید.
                    </li>
                    <li>
                      ریدایرکت ۳۰۱ از{" "}
                      <ExternalUrlCell value={generation.merge.source} /> به
                      صفحهٔ اصلی تنظیم کنید.
                    </li>
                    <li>
                      بررسی کنید نشانی قدیمی مستقیماً به صفحهٔ اصلی برسد و صفحهٔ
                      اصلی پاسخ ۲۰۰ بدهد.
                    </li>
                  </ol>
                </div>
              )}
            <fieldset
              className="min-w-0 scroll-mt-4"
              disabled={generate.isPending || save.isPending}
            >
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
                {getStandardErrorMessage(
                  save.error,
                  "ذخیره انجام نشد. اتصال و متن مقاله را بررسی کنید.",
                )}
              </p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
