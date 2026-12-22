import {
  clusterLinkUrlKey,
  normalizeTopicText,
  sameSitePage,
  isEditorialPage,
} from "./contentClusters";
import { topicKey } from "./keywordStrategy";
import { pathType, type PageType } from "./clusterPageType";

type Page = { url: string; title: string; pageType?: PageType };
const marker =
  /^(?:نمونه ?(?:کار|پروژه)(?: ?های?)?|پروژه های اجرا شده|portfolio|projects|our work)(?: |$)/u;
const clean = (value: string) => normalizeTopicText(value.split(/[|«»]/u)[0]);
function slug(url: string) {
  try {
    return normalizeTopicText(
      decodeURIComponent(
        new URL(url).pathname.split("/").filter(Boolean).at(-1) ?? "",
      ),
    );
  } catch {
    return "";
  }
}
export function portfolioArchive(page: Page) {
  const path = pathType(page.url);
  return (
    page.pageType === "portfolioCategory" ||
    path === "portfolioCategory" ||
    (path === "category" &&
      (marker.test(clean(page.title)) || marker.test(slug(page.url))))
  );
}

// The showcase is a separate destination, never evidence for a factual claim.
export function portfolioFor(
  domain: string,
  keyword: string,
  pages: Page[],
  target?: string,
) {
  const topic = topicKey(clean(keyword));
  if (!topic) return;
  const self = clusterLinkUrlKey(target ?? "");
  for (const p of pages) {
    if (
      !sameSitePage(p.url, domain) ||
      !isEditorialPage(p.url) ||
      !portfolioArchive(p) ||
      clusterLinkUrlKey(p.url) === self ||
      /\/page\/\d+\/?$/i.test(new URL(p.url).pathname)
    )
      continue;
    if (
      [clean(p.title), slug(p.url)].some(
        (t) => topicKey(t.replace(marker, "")) === topic,
      )
    )
      return p;
  }
}
