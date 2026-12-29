import { sort as sortCopy } from "remeda";
import { load } from "cheerio";
import { linkPhrases } from "@/shared/completeArticleLinks";
import {
  clusterLinkTargets,
  clusterLinkUrlKey,
  normalizeTopicText,
  type ContentCluster,
} from "@/shared/contentClusters";

// Review-only adaptation of Mohsen Tavoosi's linking rules: https://mohsentavoosi.com/en/p-en/automate-internal-links-en/
export function clusterLinkEvidence(
  html: string,
  cluster: ContentCluster,
  source: string,
) {
  const $ = load(html);
  $(
    "nav, header, footer, aside, script, style, code, pre, textarea, button, svg, [hidden], [aria-hidden=true], [role=navigation], [role=banner], [role=contentinfo], .breadcrumbs, .breadcrumb, .related-posts, .related-products, .comments-area, #comments, .post-navigation, .elementor-location-footer, .elementor-location-header, .fusion-footer, .fusion-main-menu, .wp-block-navigation, .sidebar, .menu, .toc, .table-of-contents",
  ).remove();
  const post = $(
    ".entry-content, .post-content, [itemprop=articleBody], .elementor-widget-theme-post-content",
  );
  const main = $("main, [role=main]");
  const themeContent = $(".main-body, #primary, .entry-content");
  const content =
    post.length === 1
      ? post
      : main.length
        ? main
        : themeContent.length
          ? themeContent
          : $("article");
  if (
    !content.length ||
    (!content.text().trim() && !content.find("a[href]").length)
  )
    return null;

  const anchors = content
    .find("a[href]")
    .toArray()
    .flatMap((element) => {
      const href = $(element).attr("href")?.trim();
      if (!href || href.startsWith("#")) return [];
      const destination = clusterLinkUrlKey(href, source);
      if (!destination) return [];
      const text =
        $(element).text().trim() ||
        $(element).find("img[alt]").first().attr("alt")?.trim() ||
        "";
      const rel = $(element).attr("rel") ?? "";
      const weak =
        !text ||
        /^(?:اینجا|ادامه مطلب|کلیک کنید|اینجا کلیک کنید|بیشتر|بیشتر بخوانید|اطلاعات بیشتر|لینک|click here|read more|learn more)$/iu.test(
          normalizeTopicText(text),
        );
      return [
        {
          destination,
          text,
          weak,
          restricted: /(?:^|\s)(?:nofollow|sponsored|ugc)(?:\s|$)/i.test(rel),
        },
      ];
    });
  content.find("a").replaceWith("\n");
  const blocks = content
    .find("p, li, dd")
    .toArray()
    .flatMap((element) =>
      $(element)
        .text()
        .split("\n")
        .map((text) => text.trim())
        .filter(Boolean),
    );

  return clusterLinkTargets(cluster, source).flatMap((target) => {
    const destination = clusterLinkUrlKey(target.url, source);
    if (!destination) return [];
    const links = anchors.filter((a) => a.destination === destination);
    const existing = links.find((a) => !a.weak && !a.restricted) ?? links[0];
    const title = normalizeTopicText(target.title.split("|")[0]);
    const phrases = sortCopy(
      [...new Set([...linkPhrases(target.title), title])].filter(
        (label) =>
          label.length >= 3 &&
          !/^(?:اینجا|ادامه مطلب|کلیک کنید|صفحه اصلی|اطلاعات بیشتر|بیشتر بخوانید|خواندن مطلب)$/.test(
            label,
          ),
      ),
      (a, b) => b.length - a.length,
    );
    const conflict = anchors.find(
      (a) =>
        a.destination !== destination &&
        phrases.includes(normalizeTopicText(a.text)),
    );
    const context = blocks.find((text) =>
      phrases.some((label) =>
        (" " + normalizeTopicText(text) + " ").includes(" " + label + " "),
      ),
    );
    return [
      {
        url: target.url,
        status: existing?.restricted
          ? ("restricted" as const)
          : existing?.weak
            ? ("weak" as const)
            : existing
              ? ("linked" as const)
              : conflict
                ? ("review" as const)
                : ("missing" as const),
        context: (existing
          ? existing.text
          : conflict
            ? conflict.text
            : context || ""
        ).slice(0, 280),
      },
    ];
  });
}
