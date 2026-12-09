import { load } from "cheerio";
import {
  clusterLinkTargets,
  normalizeTopicText,
  type ContentCluster,
} from "@/shared/contentClusters";

function linkKey(value: string, base: string): string | undefined {
  try {
    const url = new URL(value, base);
    if (!/^https?:$/.test(url.protocol)) return undefined;
    return `${url.host}${decodeURI(url.pathname).replace(/\/+$/, "")}${url.search}`;
  } catch {
    return undefined;
  }
}

// Review-only adaptation of Mohsen Tavoosi's linking rules: https://mohsentavoosi.com/en/p-en/automate-internal-links-en/
export function clusterLinkEvidence(
  html: string,
  cluster: ContentCluster,
  source: string,
) {
  const $ = load(html);
  $(
    "nav, header, footer, aside, script, style, code, pre, textarea, button, svg, [hidden], [aria-hidden=true]",
  ).remove();
  const main = $("main, [role=main]");
  const themeContent = $(".main-body, #primary, .entry-content");
  const content = main.length
    ? main
    : themeContent.length
      ? themeContent
      : $("article");
  if (!content.length || !content.text().trim()) return null;

  const anchors = content
    .find("a[href]")
    .toArray()
    .flatMap((element) => {
      const href = $(element).attr("href")?.trim();
      if (!href || href.startsWith("#")) return [];
      const destination = linkKey(href, source);
      return destination
        ? [{ destination, text: $(element).text().trim() }]
        : [];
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
    const destination = linkKey(target.url, source);
    if (!destination || destination === linkKey(source, source)) return [];
    const existing = anchors.find(
      (anchor) => anchor.destination === destination,
    );
    const title = normalizeTopicText(target.title);
    const conflict =
      title &&
      anchors.find((anchor) => normalizeTopicText(anchor.text) === title);
    const context =
      title &&
      blocks.find((text) =>
        ` ${normalizeTopicText(text)} `.includes(` ${title} `),
      );
    return [
      {
        url: target.url,
        status: existing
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
