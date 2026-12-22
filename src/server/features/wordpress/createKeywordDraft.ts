import type { DraftPhotos } from "./draftPhotos";
import { createWordPressDraft, listWordPressPages } from "./WordPressService";

export async function createKeywordDraft(
  projectId: string,
  draft: {
    keyword: string;
    title: string;
    content: string;
    slug: string;
    kind: "page" | "post";
    reviewedLinks?: string[];
    photos?: DraftPhotos;
  },
) {
  const {
    keyword,
    title,
    content,
    slug,
    kind,
    reviewedLinks = [],
    photos,
  } = draft;
  const related = await listWordPressPages(projectId, keyword);
  // Only previously reviewed, published matches can be distinguished by intent.
  // New matches, unpublished drafts, duplicate titles and slugs keep their guards.
  const conflict = related.find(
    (page) => page.status !== "publish" || !reviewedLinks.includes(page.link),
  );
  if (conflict) return { existing: true, page: conflict };
  return createWordPressDraft(
    projectId,
    title,
    content,
    slug,
    photos?.length ? { kind, photos } : kind,
  );
}
