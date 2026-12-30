import { z } from "zod";
import { normalizeTopicText, sameTopicTitle } from "@/shared/contentClusters";

const draftRecord = z.object({
  content: z.string(),
  keyword: z.unknown(),
  title: z.unknown(),
  reservedTopic: z.unknown(),
});
export const contentWorkspaceSearch = z.object({
  keywordId: z.string().max(120).optional(),
  targetId: z.string().max(2048).optional(),
  briefId: z.string().max(200).optional(),
  automationRef: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  mode: z.enum(["article", "page"]).optional(),
  workflow: z
    .string()
    .max(100)
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional(),
  revision: z.coerce.number().int().positive().optional(),
  planDate: z.string().max(40).optional(),
  page: z
    .string()
    .url()
    .refine((value) => /^https?:\/\//i.test(value))
    .optional(),
  title: z.string().max(180).optional(),
  keyword: z.string().max(100).optional(),
  brief: z.string().max(400).optional(),
  draft: z
    .string()
    .max(210)
    .regex(/^(legacy|[a-f0-9-]{36}|topic-[\p{L}\p{N}]+(?: [\p{L}\p{N}]+)*)$/u)
    .optional(),
});

export function topicDraftKey(keyword: string) {
  const normalized = normalizeTopicText(keyword).slice(0, 100).trimEnd();
  return normalized ? `topic-${normalized}` : undefined;
}
export function contentTopicSearch(term: string, page?: string | null) {
  const keyword = term.trim().slice(0, 100);
  return {
    keyword,
    title: keyword,
    mode: page ? ("page" as const) : ("article" as const),
    page: page ?? undefined,
    draft: page ? undefined : topicDraftKey(keyword),
  };
}
export function reservationKey(keyword: string, title: string) {
  return JSON.stringify([
    normalizeTopicText(keyword),
    normalizeTopicText(title),
  ]);
}

type DraftStorage = Pick<Storage, "length" | "key" | "getItem">;
export function savedDraftEntries(
  storage: DraftStorage,
  projectId: string,
  blog: boolean,
  includePlanned = false,
) {
  const prefix = `openseo-${blog ? "blog" : "article"}-${projectId}`;
  const drafts: {
    title: string;
    page?: string;
    draft?: string;
    keyword?: string;
  }[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key || (key !== prefix && !key.startsWith(`${prefix}:`))) continue;
    try {
      const value = draftRecord.safeParse(
        JSON.parse(storage.getItem(key) ?? "null"),
      ).data;
      if (
        !value ||
        typeof value.content !== "string" ||
        (!value.content.trim() &&
          !(
            includePlanned &&
            typeof value.keyword === "string" &&
            value.keyword.trim() &&
            typeof value.title === "string" &&
            value.title.trim() &&
            value.reservedTopic === reservationKey(value.keyword, value.title)
          ))
      )
        continue;
      const suffix = key.slice(prefix.length + 1);
      const heading = value.content
        .match(/<h[12]\b[^>]*>([\s\S]*?)<\/h[12]>/i)?.[1]
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      drafts.push({
        ...(typeof value.keyword === "string" &&
          value.keyword.trim() && {
            keyword: value.keyword.trim().slice(0, 100),
          }),
        title:
          (typeof value.title === "string" && value.title.trim()) ||
          heading ||
          (typeof value.keyword === "string" && value.keyword.trim()) ||
          "پیش‌نویس بدون عنوان",
        ...(suffix.startsWith("draft:")
          ? { draft: suffix.slice(6) }
          : /^https?:\/\//.test(suffix)
            ? { page: suffix }
            : { draft: "legacy" }),
      });
    } catch {
      /* Preserve unreadable entries; do not delete user drafts. */
    }
  }
  return drafts;
}

export function workspaceDrafts(storage: DraftStorage, projectId: string) {
  return (["page", "article"] as const).flatMap((mode) =>
    savedDraftEntries(storage, projectId, mode === "article", true).map(
      (draft) => ({
        ...draft,
        mode,
      }),
    ),
  );
}

export function competingDrafts(
  storage: DraftStorage,
  project: string,
  current: { mode: "article" | "page"; draft?: string; page?: string },
  keyword: string,
  title: string,
) {
  return (["article", "page"] as const).flatMap((mode) =>
    savedDraftEntries(storage, project, mode === "article", true)
      .filter(
        (item) =>
          !(
            mode === current.mode &&
            item.page === current.page &&
            item.draft ===
              (current.page ? undefined : (current.draft ?? "legacy"))
          ),
      )
      .filter((item) =>
        [keyword, title].some((term) =>
          [item.keyword, item.title].some(
            (label) => label && sameTopicTitle(term, label),
          ),
        ),
      )
      .map((item) => ({
        ...item,
        mode,
        exact: [keyword, title].some(
          (term, i) =>
            normalizeTopicText(term) ===
            normalizeTopicText((i === 0 ? item.keyword : item.title) ?? ""),
        ),
      })),
  );
}
