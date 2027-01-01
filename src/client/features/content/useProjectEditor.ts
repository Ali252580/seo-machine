import { getContentClusters } from "@/serverFunctions/contentClusters";
import { mapTargets } from "@/shared/siteRevisions";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { draftPhotos } from "./articleMedia";
import { linkChanges } from "@/shared/siteRevisions";
import { reservationKey } from "./contentWorkspaceData";
import { ARTICLE_MIN_SECTIONS, ARTICLE_MIN_WORDS } from "@/shared/articleDraft";
import { saveWordPressDraft } from "@/serverFunctions/wordpress";

import { useEditorTopic } from "./useEditorTopic";
import { useArticleGeneration } from "./useArticleGeneration";
export function useProjectEditor(props: Parameters<typeof useEditorTopic>[0]) {
  const editor = useEditorTopic(props);
  const {
    projectId,
    targetPage,
    setReservedTopic,
    generation,
    keyword,
    title,
    content,
    image,
    sections,
    kind,
    draftStructure,
    topic,
    topicKey,
    draftSlug,
    topicReview,
    refreshDrafts,
    drafts,
    scope,
    approval,
    setApproval,
    review,
    research,
    matchingPages,
    wordpress,
    setSerpOverlap,
    domain,
    coverageMatches,
    decisionKey,
    approved,
    merge,
    coverageStatus,
    setProposal,
  } = editor;
  const generate = useArticleGeneration(editor);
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
          photos:
            editor.settings.images === "off"
              ? []
              : draftPhotos(content, image, sections),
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
  const groups = useQuery({
    queryKey: ["contentClusters", projectId],
    queryFn: () => getContentClusters({ data: { projectId } }),
    enabled: !!content,
  });
  const linkedDraft = useMemo(
    () =>
      linkChanges(
        content,
        [
          ...mapTargets(groups.data?.clusters ?? [], targetPage ?? "", keyword),
          ...(research?.internalLinks ?? []),
        ],
        domain,
        targetPage ?? "",
        [merge, generation?.merge?.source ?? ""],
      ),
    [
      content,
      groups.data,
      keyword,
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

  return {
    ...editor,
    generate,
    save,
    canWrite,
    canCreateNewDraft,
    draftMeetsMinimum,
    validSlug,
    linkedDraft,
    reviewTopic,
    controlsBusy,
  } as const;
}
export type ProjectEditorState = ReturnType<typeof useProjectEditor>;
