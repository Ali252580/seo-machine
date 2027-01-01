import { articleGoals } from "@/shared/articleStructure";
import { withContents } from "@/shared/articlePresentation";
import { inferIntent } from "@/shared/editorial";
import { optionsError } from "@/shared/articleOptions";
import { inspectArticleDraft } from "@/shared/articleDraft";
import { outlineBrand } from "@/shared/outlineRequest";
import { googleIdeaBrief } from "@/shared/googleContentIdeas";
import { resolveWritingProfile } from "@/shared/writingProfiles";
import { useMutation } from "@tanstack/react-query";

import { fallbackOutline } from "./fallbackOutline";
import { planArticle } from "@/shared/planArticle";
import { recentStudy, searchSources, readForOutline } from "./researchQueries";
import { researchNotes, writingSources } from "@/shared/researchDigest";
import { buildArticlePrompt } from "@/client/features/content/buildArticlePrompt";
import {
  articleHtml,
  isArticleNetworkError,
  requireGeneratedArticle,
} from "@/client/features/content/articleChatUtils";
import {
  draftResearchOutline,
  readMergeSource,
} from "@/serverFunctions/contentResearch";
import { findOwnSearchResults } from "@/shared/articleSearchEvidence";
import { clusterLinkUrlKey } from "@/shared/contentClusters";
import { createSamSession } from "@/serverFunctions/sam";
import {
  getSamVercelMessages,
  sendSamVercelMessage,
} from "@/serverFunctions/samVercel";

type ArticleSearchItem = Awaited<
  ReturnType<typeof searchSources>
>["items"][number];

import type { useEditorTopic } from "./useEditorTopic";
type EditorTopic = ReturnType<typeof useEditorTopic>;
async function reviewSources({
  projectId,
  targetPage,
  project,
  queryClient,
  researchWeb,
  topic,
  topicKey,
  topicReview,
  refreshDrafts,
  scope,
  approval,
  setResearchProgress,
  setGenerationStage,
  serpOverlap,
  setSerpOverlap,
  setUnavailableSerpTopic,
  selectedReferences,
  referenceTranslation,
  badReferences,
  needsSearch,
  pageList,
  decisionKey,
  ready,
}: EditorTopic) {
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
    const results = await searchSources(queryClient, projectId, topic.keyword);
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
  if (!ready && !reading && researchWeb) {
    setGenerationStage("مطالعهٔ منابع");
    reading = await readForOutline(
      queryClient,
      projectId,
      topic.keyword,
      serp,
      { selected: selectedReferences, translatedTopic: referenceTranslation },
    );
  }
  if (researchWeb && (reading?.references.length ?? 0) < 2) {
    const urls = reading?.references.map((r) => r.url) ?? [];
    setResearchProgress({
      results: serp.length,
      read: urls.length,
      urls,
      domains: 0,
      action: "",
    });
    throw new Error(
      urls.length
        ? "فقط یک منبع مرتبط خوانده شد. یک صفحهٔ مرتبط از سایت دیگری اضافه کنید. برای منابع خارجی، معادل موضوع را به زبان منبع وارد کنید."
        : "متن مرتبطی پیدا نشد. در معرفی منابع دلخواه دو نشانی مستقیم مقاله وارد کنید. برای منابع خارجی، معادل موضوع را به زبان منبع بنویسید.",
    );
  }
  return {
    evidence,
    reviewedPages,
    cleared,
    serp,
    searchSource,
    local,
    reused,
    reading,
  };
}
export function useArticleGeneration(editor: EditorTopic) {
  const {
    projectId,
    targetPage,
    brand,
    queryClient,
    setGeneration,
    brief,
    profile,
    keyword,
    title,
    setContent,
    kind,
    draftStructure,
    activeWritingProfile,
    topic,
    scope,
    setResearchProgress,
    setGenerationStage,
    needsSearch,
    merge,
    planKey,
    setProposal,
    ready,
  } = editor;
  const generate = useMutation({
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["billing-account"] });
    },
    mutationFn: async () => {
      const issue = optionsError(editor.settings);
      if (issue) throw Error(issue);
      const opt = editor.settings;
      const range = articleGoals(
        kind,
        opt.type === "auto" ? inferIntent(title) : opt.type,
        opt,
      );
      const {
        evidence,
        reviewedPages,
        cleared,
        serp,
        searchSource,
        local,
        reused,
        reading,
      } = await reviewSources(editor);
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
        urls: selectedSources.map((r) => r.url),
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
            brand: outlineBrand.parse(brand),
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
            { brand, outline: ready.outline, settings: opt, range },
          ),
        },
      }).catch(async (error: unknown) => {
        if (!isArticleNetworkError(error)) throw error;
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
        content: requireGeneratedArticle(
          result.assistantMessage.content,
          result.finishReason,
          verifiedLinks,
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
      setContent(
        withContents(
          generatedContent,
          editor.settings.toc,
          (editor.settings.language === "auto"
            ? (editor.project?.languageCode ?? "fa")
            : editor.settings.language
          ).startsWith("fa"),
          inspectArticleDraft(generatedContent).wordCount,
        ),
      );
      setGeneration(generatedBy);
    },
  });
  return generate;
}
