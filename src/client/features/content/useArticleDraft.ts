import {
  articleOptions,
  defaults,
  type ArticleOptions,
} from "@/shared/articleOptions";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { z } from "zod";
import {
  resolveWritingProfile,
  type WritingProfile,
} from "@/shared/writingProfiles";
import { recommendationPage } from "@/client/features/dashboard/recommendationPage";
import {
  uploadedSections,
  type SectionImages,
  type ArticleImage,
} from "./articleMedia";
const storedImage = z.object({
  id: z.number(),
  url: z
    .string()
    .url()
    .regex(/^https?:\/\//i),
  preview: z.string(),
  mediaType: z.string(),
  alt: z.string(),
  caption: z.string().optional(),
  description: z.string().optional(),
});

const localDraft = z.object({
  settings: articleOptions.optional().catch(undefined),
  generation: z
    .object({
      rationale: z.array(z.string()).optional(),
      review: z
        .object({
          status: z.enum(["revised", "unchanged", "unavailable", "reverted"]),
          changes: z.number().int().min(0).max(4),
        })
        .optional(),
      skills: z.array(z.string()).optional(),
      reading: z
        .object({
          attempted: z.number(),
          references: z.array(
            z.object({
              title: z.string(),
              url: z
                .string()
                .url()
                .regex(/^https?:\/\//i),
              reason: z.string(),
              commercial: z.boolean().optional(),
              structure: z
                .object({
                  headings: z.array(z.string()),
                  formats: z.array(z.string()),
                })
                .optional(),
              excerpt: z.string(),
            }),
          ),
        })
        .optional(),
      merge: z
        .object({ source: z.string().url(), primary: z.string().url() })
        .optional(),
    })
    .optional(),
  brief: z.string().max(400).optional(),
  referenceTranslation: z.string().max(90).optional(),
  referenceUrls: z.string().optional(),
  researchWeb: z.boolean().optional(),
  reservedTopic: z.string().optional(),
  profile: z
    .enum([
      "guide",
      "comparison",
      "troubleshooting",
      "reference",
      "service",
      "product",
    ])
    .optional(),
  keyword: z.string(),
  title: z.string(),
  slug: z.string(),
  content: z.string(),
  kind: z.enum(["page", "post"]).optional(),
  sections: z.record(z.string(), storedImage).optional(),
  image: storedImage.nullable().optional(),
});

export function articleDraftKey(
  projectId: string,
  targetPage?: string,
  blog = false,
  draftId?: string,
) {
  return `openseo-${blog ? "blog" : "article"}-${projectId}${targetPage ? `:${targetPage}` : draftId ? `:draft:${draftId}` : ""}`;
}

function draftPageSlug(targetPage?: string) {
  let pageSlug = "";
  if (targetPage) {
    try {
      pageSlug =
        new URL(targetPage).pathname.split("/").filter(Boolean).at(-1) ?? "";
    } catch {
      /* Invalid URLs do not discard a saved article. */
    }
    try {
      pageSlug = decodeURIComponent(pageSlug);
    } catch {
      /* Preserve literal percent characters. */
    }
  }
  return pageSlug;
}

/** Resolve a complete snapshot so missing drafts never inherit another page's fields. */
export function loadArticleDraft(
  storageKey: string,
  targetPage?: string,
  suggestedTitle?: string,
  blog = false,
  ...suggestions: [suggestedKeyword?: string, suggestedBrief?: string]
) {
  const [suggestedKeyword, suggestedBrief] = suggestions;
  let data: z.infer<typeof localDraft> | undefined;
  let storageError = false;
  try {
    const saved = localDraft.safeParse(
      JSON.parse(localStorage.getItem(storageKey) ?? "null"),
    );
    if (saved.success) data = saved.data;
  } catch {
    storageError = true;
  }
  const pageSlug = draftPageSlug(targetPage);
  const pageName = targetPage
    ? (recommendationPage(targetPage)?.title ?? "")
    : "";
  const proposed = suggestedTitle?.split(/[|｜]/)[0].trim() || pageName;
  const kind = blog ? "post" : (data?.kind ?? "page");
  return {
    storageError,
    draft: {
      settings: data?.settings,
      generation: data?.generation,
      reservedTopic: data?.reservedTopic,
      brief: data?.brief ?? suggestedBrief ?? "",
      ...referenceSettings(data),
      profile: resolveWritingProfile(kind, data?.profile, targetPage),
      keyword: data?.keyword ?? (suggestedKeyword || proposed).slice(0, 100),
      title: data?.title ?? (suggestedTitle || pageName).slice(0, 180),
      slug: targetPage ? pageSlug : (data?.slug ?? ""),
      content: data?.content ?? "",
      kind,
      sections: data?.sections ?? {},
      image: data?.image?.url ? data.image : null,
    },
  };
}

export function persistArticleDraft(
  key: string,
  draft: z.infer<typeof localDraft>,
): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

/** Keeps article drafts isolated by project and target URL. */
export function useArticleDraft({
  projectId,
  targetPage,
  suggestedTitle,
  blog = false,
  draftId,
  suggestedKeyword,
  suggestedBrief,
}: {
  projectId: string;
  targetPage?: string;
  suggestedTitle?: string;
  blog?: boolean;
  draftId?: string;
  suggestedKeyword?: string;
  suggestedBrief?: string;
}) {
  const projectDefaults = useQuery({
    queryKey: ["writing-defaults", projectId],
    queryFn: async () =>
      (await import("@/serverFunctions/writingDefaults")).getWritingDefaults({
        data: { projectId },
      }),
    retry: false,
    staleTime: 60000,
  });
  const [preferences, setPreferences] = useState<ArticleOptions>();
  const settings = preferences ?? projectDefaults.data ?? defaults;
  const [brief, setBrief] = useState("");
  const [referenceTranslation, setReferenceTranslation] = useState("");
  const [referenceUrls, setReferenceUrls] = useState("");
  const [researchWeb, setResearchWeb] = useState(true);
  const [reservedTopic, setReservedTopic] = useState<string>();
  const [generation, setGeneration] =
    useState<z.infer<typeof localDraft>["generation"]>();
  const [profile, setProfile] = useState<WritingProfile>(() =>
    resolveWritingProfile(blog ? "post" : "page", undefined, targetPage),
  );
  const [keyword, setKeyword] = useState("");
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [content, setContent] = useState("");
  const [kind, setKind] = useState<"page" | "post">(blog ? "post" : "page");
  const [sections, setSections] = useState<SectionImages>({});
  const [image, setImage] = useState<ArticleImage | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [storageError, setStorageError] = useState(false);
  const storageKey = articleDraftKey(projectId, targetPage, blog, draftId);

  useEffect(() => {
    const loaded = loadArticleDraft(
      storageKey,
      targetPage,
      suggestedTitle,
      blog,
      suggestedKeyword,
      suggestedBrief,
    );
    const draft = loaded.draft;
    setPreferences(draft.settings);
    setGeneration(draft.generation);
    setBrief(draft.brief);
    setReferenceUrls(draft.referenceUrls);
    setReferenceTranslation(draft.referenceTranslation);
    setResearchWeb(draft.researchWeb);
    setReservedTopic(draft.reservedTopic);
    setProfile(draft.profile);
    setKeyword(draft.keyword);
    setTitle(draft.title);
    setSlug(draft.slug);
    setContent(draft.content);
    setKind(draft.kind);
    setImage(draft.image);
    setSections(draft.sections);
    setStorageError(loaded.storageError);
    setLoadedKey(storageKey);
  }, [
    storageKey,
    targetPage,
    suggestedTitle,
    blog,
    suggestedKeyword,
    suggestedBrief,
  ]);

  useEffect(() => {
    // Never write the previous page's state into the next page's storage key.
    if (loadedKey !== storageKey) return;
    setStorageError(
      !persistArticleDraft(storageKey, {
        settings: preferences ?? projectDefaults.data ?? undefined,
        referenceUrls,
        referenceTranslation,
        researchWeb,
        reservedTopic,
        generation,
        brief,
        profile,
        keyword,
        title,
        slug,
        content,
        kind,
        sections: uploadedSections(sections),
        image: image?.url ? image : null,
      }),
    );
  }, [
    loadedKey,
    preferences,
    projectDefaults.data,
    referenceUrls,
    referenceTranslation,
    researchWeb,
    reservedTopic,
    generation,
    storageKey,
    brief,
    profile,
    keyword,
    title,
    slug,
    content,
    kind,
    image,
    sections,
  ]);

  return {
    settings,
    setPreferences,
    setReservedTopic,
    referenceUrls,
    setReferenceUrls,
    referenceTranslation,
    setReferenceTranslation,
    researchWeb,
    setResearchWeb,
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
    kind,
    setKind,
    image,
    setImage,
    sections,
    setSections,
    storageKey,
  };
}
function referenceSettings(data?: z.infer<typeof localDraft>) {
  return {
    referenceTranslation: data?.referenceTranslation ?? "",
    referenceUrls: data?.referenceUrls ?? "",
    researchWeb: data?.researchWeb ?? true,
  };
}
