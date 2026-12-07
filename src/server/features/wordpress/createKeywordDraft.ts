import { createWordPressDraft, listWordPressPages } from "./WordPressService";

export async function createKeywordDraft(
  projectId: string,
  keyword: string,
  title: string,
  content: string,
  slug: string,
  kind: "page" | "post",
  reviewedLinks: string[] = [],
) {
  const related = await listWordPressPages(projectId, keyword);
  // Only previously reviewed, published matches can be distinguished by intent.
  // New matches, unpublished drafts, duplicate titles and slugs keep their guards.
  const conflict = related.find(
    (page) => page.status !== "publish" || !reviewedLinks.includes(page.link),
  );
  if (conflict) return { existing: true, page: conflict };
  return createWordPressDraft(projectId, title, content, slug, kind);
}
