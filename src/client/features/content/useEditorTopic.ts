import { isArticleNetworkError } from "./articleChatUtils";
import type { ExecutionRef } from "./useKeywordExecution";
import {
  writingProfiles,
  resolveWritingProfile,
} from "@/shared/writingProfiles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import type { planArticle } from "@/shared/planArticle";
import {
  recentStudy,
  distinctReferenceSites,
  type Reading,
} from "./researchQueries";
import { useArticleDraft } from "@/client/features/content/useArticleDraft";
import { researchContentTarget } from "@/serverFunctions/contentResearch";
import { useProjectMarket } from "@/client/features/projects/useProjectMarket";
import { competingDrafts } from "./contentWorkspaceData";
import { comparisonKey, pageIdentity } from "@/shared/articleCompetition";
import { inspectArticleDraft, suggestArticleSlug } from "@/shared/articleDraft";
import { brainNotes, useBrandBrain } from "./BrandBrain";
import { getWordPressStatus } from "@/serverFunctions/wordpress";

import type { searchArticleEvidence } from "@/serverFunctions/webResearch";
type ArticleSearchItem = Awaited<
  ReturnType<typeof searchArticleEvidence>
>["items"][number];

export function useEditorTopic({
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
  const draft = useArticleDraft({
    projectId,
    targetPage,
    suggestedTitle,
    blog,
    draftId,
    suggestedKeyword,
    suggestedBrief,
  });
  const {
    referenceUrls,
    researchWeb,
    setGeneration,
    brief,
    profile,
    keyword,
    title,
    slug,
    content,
    setContent,
    kind: savedKind,
  } = draft;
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
        retry: (count, error) => count < 1 && isArticleNetworkError(error),
        staleTime: refresh ? 0 : 5 * 60 * 1000,
        queryFn: async () => {
          const { topicCoverage: coverage, ...evidence } =
            await researchContentTarget({ data: topic });
          return { key: topicKey, evidence, coverage: coverage ?? null };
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
    urls?: string[];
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
  const needsSearch = researchWeb && selectedReferences.length < 2;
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
    draft.settings,
    topicKey,
    kind,
    profile,
    brief,
    brand,
    scope,
    merge,
    researchWeb,
    selectedReferences,
    draft.referenceTranslation.trim(),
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
  return {
    projectId,
    targetPage,
    suggestedTitle,
    suggestedBrief,
    workflow,
    blog,
    project,
    brain,
    brand,
    queryClient,
    ...draft,
    kind,
    draftStructure,
    activeWritingProfile,
    topic,
    topicKey,
    canReviewTopic,
    suggestedSlug,
    draftSlug,
    topicReview,
    draftCheck,
    refreshDrafts,
    drafts,
    scope,
    setScope,
    approval,
    setApproval,
    setMergeSource,
    review,
    research,
    matchingPages,
    wordpress,
    researchProgress,
    setResearchProgress,
    generationStage,
    setGenerationStage,
    serpOverlap,
    setSerpOverlap,
    unavailableSerpTopic,
    setUnavailableSerpTopic,
    domain,
    selectedReferences,
    badReferences,
    needsSearch,
    reviewCoverage,
    pageList,
    coverageMatches,
    decisionKey,
    signature,
    approved,
    merge,
    coverageStatus,
    canGenerateFromReview,
    sharedStudy,
    planKey,
    setProposal,
    ready,
  } as const;
}
