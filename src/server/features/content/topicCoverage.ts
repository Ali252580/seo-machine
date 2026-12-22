import { clusterSearchTopic, sameTopicTitle } from "@/shared/contentClusters";
import { definitionQuery, subjectKey } from "@/shared/articleFocus";

type Page = { url: string; title: string };

export function overlappingTopicPages(
  keyword: string,
  pages: Page[],
  synonyms: readonly string[] = [],
): Page[] {
  const subject = subjectKey(keyword, synonyms);
  if (subject && definitionQuery(keyword)) {
    // A definition is covered by a dedicated overview, not every case study
    // or price page that happens to contain the head term.
    return pages.filter((page) =>
      [page.title.split(/[|｜»]/u)[0], clusterSearchTopic(page.url)].some(
        (label) => subjectKey(label, synonyms) === subject,
      ),
    );
  }
  return pages.filter((page) =>
    [page.title.split(/[|｜»]/u)[0], clusterSearchTopic(page.url)].some(
      (label) =>
        sameTopicTitle(keyword, label) ||
        (!!subject && subjectKey(label, synonyms) === subject),
    ),
  );
}
