import { DomUtils, parseDocument } from "htmlparser2";
import robotsParser from "robots-parser";
import { isEditorialPage } from "@/shared/contentClusters";

type Read = (url: string) => Promise<string | null>;
const priority = (url: string) =>
  /(?:post|page|product|category|article|blog|service)(?:[-_]|\.xml)/i.test(
    url,
  );
const unique = (items: string[]) => [...new Set(items)];
function localUrl(raw: string, base: string) {
  try {
    const site = new URL(base);
    const value = new URL(raw.trim(), base);
    if (
      !/^https?:$/.test(value.protocol) ||
      value.username ||
      value.password ||
      value.port !== site.port ||
      value.hostname.replace(/^www\./, "") !==
        site.hostname.replace(/^www\./, "")
    )
      return;
    value.hash = "";
    // Fetch through the validated origin even when the XML uses a www alias.
    value.protocol = site.protocol;
    value.host = site.host;
    return value.href;
  } catch {
    return;
  }
}
function links(html: string, base: string) {
  const anchors = DomUtils.findAll(
    (n) => n.name === "a" && !!n.attribs.href,
    parseDocument(html).children,
  );
  return anchors.flatMap((a) => {
    const url = localUrl(a.attribs.href, base);
    if (
      !url ||
      url.length > 1000 ||
      new URL(url).search ||
      !isEditorialPage(url) ||
      /\.(?:jpg|jpeg|png|gif|webp|svg|zip|pdf|mp4|xml|css|js)\/?$/i.test(url)
    )
      return [];
    return [{ url, label: DomUtils.textContent(a).trim().slice(0, 120) }];
  });
}
function sitemapEntries(xml: string, origin: string) {
  const matches = xml.matchAll(
    /<(?:sm:)?loc\b[^>]*>\s*(?:<!\[CDATA\[)?([^<]*?)(?:\]\]>)?\s*<\/(?:sm:)?loc>/gi,
  );
  return unique(
    Array.from(matches, (m) =>
      localUrl(m[1].replace(/&amp;/g, "&"), origin),
    ).filter((url): url is string => !!url),
  );
}
export type ClusterSiteIndex = {
  urls: string[];
  blocked: boolean;
  source: "gsc" | "xml" | "links" | "none";
  anchors: Record<string, string>;
};

// Preserve partial results when one slow shard stalls. Sitemap indexes and
// fallback navigation share a single request budget per discovery.
export async function clusterSiteIndex(
  root: string,
  limit: number,
  read: Read,
  submitted: string[] = [],
): Promise<ClusterSiteIndex> {
  const origin = new URL(root).origin;
  const end = Date.now() + 13500;
  async function get(url: string, ms: number) {
    const remaining = Math.min(ms, end - Date.now());
    if (remaining <= 0) return null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        read(url),
        new Promise<null>((r) => {
          timer = setTimeout(() => r(null), remaining);
        }),
      ]);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  const robots = robotsParser(
    origin + "/robots.txt",
    (await get(origin + "/robots.txt", 2000)) ?? "",
  );
  const allowed = (url: string) =>
    robots.isAllowed(url, "SEO-Machine") !== false;
  const home = allowed(root) ? get(root, 4500) : Promise.resolve(null);
  const registered = new Set(
    submitted
      .map((path) => localUrl(path, origin))
      .filter((v): v is string => !!v),
  );
  let usedGoogle = false;
  const queue = unique(
    [
      ...registered,
      ...robots.getSitemaps(),
      "/sitemap_index.xml",
      "/sitemap.xml",
      "/wp-sitemap.xml",
      "/sitemap-index.xml",
    ].flatMap((path) => {
      const url = localUrl(path, origin);
      return url ? [url] : [];
    }),
  );
  const seen = new Set<string>();
  const pages = new Set<string>();
  function consume(xml: string, fromGoogle: boolean, next: string[]) {
    if (/<(?:sm:)?sitemapindex\b/i.test(xml)) {
      const urls = sitemapEntries(xml, origin).slice(0, 30);
      if (fromGoogle) for (const url of urls) registered.add(url);
      next.push(...urls);
      return;
    }
    if (!/<(?:sm:)?urlset\b/i.test(xml)) return;
    for (const url of sitemapEntries(xml, origin)) {
      if (pages.size >= limit) break;
      if (!allowed(url) || !isEditorialPage(url) || url.length > 1000) continue;
      pages.add(url);
      if (fromGoogle) usedGoogle = true;
    }
  }
  while (
    queue.length &&
    seen.size < 18 &&
    pages.size < limit &&
    Date.now() < end
  ) {
    const batch = unique(queue.splice(0, Math.min(4, 18 - seen.size))).filter(
      (url) => !seen.has(url) && allowed(url),
    );
    const docs = await Promise.all(
      batch.map((url) => {
        seen.add(url);
        return get(url, 6000);
      }),
    );
    const next: string[] = [];
    for (const [index, xml] of docs.entries()) {
      if (xml) consume(xml, registered.has(batch[index]), next);
    }
    const pending = unique(next.filter((url) => !seen.has(url)));
    queue.unshift(
      ...pending.filter(priority),
      ...pending.filter((url) => !priority(url)),
    );
  }
  const anchors: Record<string, string> = {};
  function collect(html: string | null, base: string) {
    if (!html) return;
    for (const { url, label } of links(html, base)) {
      if (!allowed(url)) continue;
      if (!anchors[url] || label.length > anchors[url].length)
        anchors[url] = label;
      if (Object.keys(anchors).length >= Math.min(limit, 500)) break;
    }
  }
  collect(await home, root);
  const xml = pages.size > 0;
  if (!xml) {
    const branches = Object.keys(anchors)
      .filter((url) => url !== root)
      .slice(0, 3);
    await Promise.all(
      branches.map(async (url) => collect(await get(url, 2500), url)),
    );
  }
  const urls = unique([
    ...(allowed(root) ? [root] : []),
    ...pages,
    ...Object.keys(anchors),
  ]).slice(0, limit);
  return {
    urls,
    anchors,
    blocked: !urls.length,
    source: usedGoogle
      ? "gsc"
      : xml
        ? "xml"
        : Object.keys(anchors).length
          ? "links"
          : "none",
  };
}
