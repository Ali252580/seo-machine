import { gscSiteMatchesProjectDomain } from "@/server/features/gsc/gscProjectSite";
// Lightweight, dependency-free site reading shared by the chat agents
// (onboarding + SAM): discover URLs from the sitemap (falling back to the
// homepage) and extract readable text from each page via plain fetch. This is
// enough to let the model infer what a site does. JS-heavy sites degrade
// gracefully (less text); a Browser Rendering upgrade can slot in behind this
// same interface later.

import { normalizeAndValidateStartUrl } from "@/server/lib/audit/url-policy";
import { clusterSiteIndex, type ClusterSiteIndex } from "./clusterSiteIndex";
import { DomUtils, parseDocument } from "htmlparser2";

const MAX_PAGES = 5;
const PER_PAGE_CHAR_LIMIT = 4000;
const ARTICLE_PAGE_CHAR_LIMIT = 6500;
const FETCH_TIMEOUT_MS = 10_000;
const MAX_RESPONSE_BYTES = 2_000_000;
import { pageTransport } from "./pageTransport";

type ScrapedPage = {
  url: string;
  title: string | null;
  text: string;
};

type SiteReadResult = {
  pages: ScrapedPage[];
  /** True when we couldn't read any page (blocked, offline, etc.). */
  blocked: boolean;
};

// Bounded read: accumulate up to MAX_RESPONSE_BYTES regardless of whether
// content-length is present (chunked / CDN responses often omit it).
async function readBoundedText(response: Response): Promise<string | null> {
  if (Number(response.headers.get("content-length")) > MAX_RESPONSE_BYTES) {
    await response.body?.cancel();
    return null;
  }
  const reader = response.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let result = "";
  let bytesRead = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytesRead += value.byteLength;
    if (bytesRead > MAX_RESPONSE_BYTES) {
      await reader.cancel();
      return null;
    }
    result += decoder.decode(value, { stream: true });
  }
  result += decoder.decode();
  return result;
}

type ReadTrace = { finalUrl: string; status?: number; reason?: string };

async function fetchText(
  url: string,
  trace: ReadTrace = { finalUrl: url },
  domain?: string,
  timeoutMs = FETCH_TIMEOUT_MS,
): Promise<string | null> {
  const signal = AbortSignal.timeout(timeoutMs);
  const deadline = Date.now() + timeoutMs;
  try {
    for (let hop = 0; hop <= 4; hop++) {
      trace.finalUrl = url;
      trace.status = undefined;
      const response = await pageTransport(url, signal, deadline, hop);
      trace.status = response.status;
      if (response.ok) {
        if (!response.body) {
          trace.reason = "پاسخ خالی";
          return null;
        }
        const html = await readBoundedText(response);
        if (!html)
          trace.reason = html === null ? "حجم بیش از ۲ مگابایت" : "پاسخ خالی";
        return html;
      }
      await response.body?.cancel();
      if (response.status < 300 || response.status >= 400) {
        trace.reason = "خطای HTTP";
        return null;
      }
      const location = response.headers.get("location");
      if (!location || hop === 4) {
        trace.reason = "تغییر مسیر ناقص یا طولانی";
        return null;
      }
      try {
        url = await normalizeAndValidateStartUrl(new URL(location, url).href);
        if (domain && !gscSiteMatchesProjectDomain(url, domain)) {
          trace.reason = "تغییر مسیر خارج از دامنه";
          return null;
        }
      } catch {
        trace.reason = "مقصد تغییر مسیر نامعتبر یا مسدود";
        return null;
      }
    }
  } catch (error) {
    trace.reason =
      signal.aborted ||
      (error instanceof Error && error.name === "TimeoutError")
        ? "پایان مهلت دریافت"
        : "خطای شبکه";
  }
  return null;
}

/** Public reads keep the same DNS, redirect, timeout and response-size guards. */
export async function readPublicText(url: string): Promise<string | null> {
  try {
    return await fetchText(await normalizeAndValidateStartUrl(url));
  } catch {
    return null;
  }
}

/**
 * Pulls page URLs from a sitemap body. Resolves relative/protocol-relative
 * <loc> entries against the origin and keeps same-origin URLs only.
 * The caller distinguishes index entries from page entries.
 */
function parseSitemapUrls(xml: string, origin: string): string[] {
  const urls: string[] = [];
  const regex = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(xml)) !== null) {
    let resolved: string;
    try {
      resolved = new URL(decodeEntities(match[1]), origin).toString();
    } catch {
      continue;
    }
    if (
      new URL(resolved).origin === origin &&
      !new URL(resolved).username &&
      !new URL(resolved).password
    ) {
      urls.push(resolved);
    }
  }
  return urls;
}

function extractTitle(html: string): string | null {
  const match = /<title[^>]*>([^<]*)<\/title>/i.exec(html);
  return match ? decodeEntities(match[1].trim()) : null;
}

/** Strips scripts/styles/tags and collapses whitespace into readable text. */
function htmlToText(html: string): string {
  const withoutBlocks = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");
  const text = withoutBlocks
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return decodeEntities(text);
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

/** Use the page's actual sections as evidence for a rewrite. */
function articleBodyText(html: string, setup = false) {
  const document = parseDocument(html);
  const main = DomUtils.findOne(
    (tag) => tag.name === "main" || tag.attribs.role === "main",
    document.children,
  );
  const body =
    main ??
    DomUtils.findOne((tag) => tag.name === "article", document.children) ??
    DomUtils.findOne((tag) => tag.name === "body", document.children);
  const fullBody = setup
    ? DomUtils.findOne((tag) => tag.name === "body", document.children)
    : undefined;
  const nodes = fullBody?.children ?? body?.children ?? document.children;
  for (const tag of DomUtils.findAll(
    (node) =>
      /^(?:nav|header|footer|aside|script|style|noscript|form)$/.test(
        node.name,
      ),
    nodes,
  )) {
    DomUtils.removeElement(tag);
  }
  const lines = DomUtils.findAll(
    (tag) => /^(?:h[1-3]|p|li|tr)$/.test(tag.name),
    body?.children ?? document.children,
  )
    .map((tag) => DomUtils.textContent(tag).replace(/\s+/gu, " ").trim())
    .filter(Boolean);
  const text = [...new Set(lines)].join("\n");
  if (setup && text.length < 80) {
    // Builders often put the service description directly in div/span nodes.
    const all = (fullBody?.children ?? body?.children ?? document.children)
      .map((node) => DomUtils.textContent(node))
      .join(" ")
      .replace(/\s+/gu, " ")
      .trim();
    return (all.length > text.length ? all : text).slice(
      0,
      ARTICLE_PAGE_CHAR_LIMIT,
    );
  }
  if (!text) return htmlToText(html).slice(0, ARTICLE_PAGE_CHAR_LIMIT);
  if (text.length <= ARTICLE_PAGE_CHAR_LIMIT) return text;
  // Service areas often sit near the middle of the page, outside both excerpts.
  const coverage = lines.findIndex((line) =>
    /^(?:مناطق تحت پوشش|محله‌های تحت پوشش|محدوده[ٔ‌ی\s]+(?:خدمات|پوشش)|service areas|areas (?:we serve|covered))(?:\s|$)/iu.test(
      line,
    ),
  );
  const placeList = lines.find((line) =>
    /(?:مناطق|محله[‌ ]های) [^()]{1,55}\([^()]{8,260}\)/u.test(line),
  );
  const localDetails = [
    placeList?.slice(0, 400),
    ...(coverage < 0 ? [] : lines.slice(coverage, coverage + 7)),
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 900);
  const prioritized = localDetails ? `${localDetails}\n\n` : "";
  return (
    prioritized +
    text.slice(0, 4_000 - prioritized.length) +
    "\n…\n" +
    text.slice(-2_400)
  );
}

export async function readSetupPage(
  raw: string,
  domain: string,
  inspectHtml?: (html: string, finalUrl: string) => void,
  retryNetwork = false,
) {
  const started = Date.now();
  const trace: ReadTrace = { finalUrl: raw };
  const finish = (reason: string, page?: ScrapedPage) => ({
    page,
    trace: {
      url: raw,
      finalUrl: trace.finalUrl.split(/[?#]/)[0],
      status: trace.status,
      ms: Date.now() - started,
      reason,
    },
  });
  let url: string;
  try {
    url = await normalizeAndValidateStartUrl(raw);
    if (!gscSiteMatchesProjectDomain(url, domain))
      return finish("خارج از دامنه");
  } catch {
    return finish("نشانی نامعتبر یا مسدود");
  }
  const deadline = Date.now() + FETCH_TIMEOUT_MS + 4500;
  let html = await fetchText(url, trace, domain);
  // Only retry a transport failure, never an explicit refusal or an invalid page.
  if (
    retryNetwork &&
    !html &&
    (trace.reason === "خطای شبکه" || trace.reason === "پایان مهلت دریافت") &&
    deadline - Date.now() > 1000
  ) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    trace.reason = undefined;
    html = await fetchText(
      url,
      trace,
      domain,
      Math.min(4500, Math.max(1, deadline - Date.now())),
    );
  }
  if (!html) return finish(trace.reason ?? "دریافت ناموفق");
  try {
    const title =
      extractTitle(html) ||
      htmlToText(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1] ?? "");
    if (!title) return finish("بدون عنوان و H1");
    if (
      /\b404\b|not found|صفحه پیدا نشد|just a moment|access denied/i.test(title)
    )
      return finish("صفحهٔ خطا یا مسدود");
    inspectHtml?.(html, trace.finalUrl);
    const text = articleBodyText(html, true);
    if (text.trim().length < 80) return finish("متن کمتر از ۸۰ نویسه");
    return finish(
      "خوانده شد",
      structuredClone({ url: trace.finalUrl, title, text }),
    );
  } catch {
    return finish("خطای استخراج متن");
  }
}

/** Fetches one (already-validated) URL and shapes it as a page, or null if it
 * couldn't be read or yielded no text. */
async function scrapePage(
  url: string,
  articleBody = false,
  inspectHtml?: (html: string) => void,
  sameSiteOnly = false,
): Promise<ScrapedPage | null> {
  const html = await fetchText(url, undefined, sameSiteOnly ? url : undefined);
  if (!html) {
    return null;
  }
  inspectHtml?.(html);
  const text = articleBody
    ? articleBodyText(html)
    : htmlToText(html).slice(0, PER_PAGE_CHAR_LIMIT);
  if (text.length === 0) {
    return null;
  }
  // Extracted titles and shortened text can retain their entire source string
  // in V8. Detach them before pages accumulate in results or chat transcripts.
  return structuredClone({ url, title: extractTitle(html), text });
}

/**
 * Reads a specific list of page URLs as plain text — used when the caller names
 * exact pages (the user's own or a competitor's) rather than asking us to
 * discover a site. Each URL is independently run through the SSRF guard, so a
 * blocked or unreachable URL is skipped rather than failing the batch.
 */
export async function readPages(
  urls: string[],
  maxPages: number = MAX_PAGES,
  options: {
    articleBody?: boolean;
    sameSiteOnly?: boolean;
    inspectHtml?: (html: string) => void;
  } = {},
): Promise<SiteReadResult> {
  const pages: ScrapedPage[] = [];
  for (const rawUrl of urls.slice(0, maxPages)) {
    let url: string;
    try {
      // Re-validates host, blocks private/metadata IPs, does DoH DNS resolution.
      url = await normalizeAndValidateStartUrl(rawUrl);
    } catch {
      continue; // blocked or unparseable URL
    }
    const page = await scrapePage(
      url,
      options.articleBody,
      options.inspectHtml,
      options.sameSiteOnly,
    );
    if (page) {
      pages.push(page);
    }
  }

  return { pages, blocked: pages.length === 0 };
}

/**
 * Lists a site's page URLs without reading them: the homepage plus what the
 * sitemap declares, capped at `limit`. Lets an agent see what a site has and
 * choose which pages to read (readPages) instead of blindly taking the first N.
 */
export async function discoverSiteUrls(
  domain: string,
  limit: number,
  mode?: "cluster",
  submitted: string[] = [],
): Promise<{
  urls: string[];
  blocked: boolean;
  source?: ClusterSiteIndex["source"];
  anchors?: Record<string, string>;
}> {
  let rootUrl: string;
  try {
    rootUrl = await normalizeAndValidateStartUrl(domain);
  } catch {
    // Blocked (private/metadata host) or unparseable domain — nothing to list.
    return { urls: [], blocked: true };
  }
  if (mode === "cluster")
    return clusterSiteIndex(rootUrl, limit, fetchText, submitted);
  const origin = new URL(rootUrl).origin;

  const discovered: string[] = [];
  const robots = await fetchText(`${origin}/robots.txt`);
  const declared = [...(robots ?? "").matchAll(/^sitemap:\s*(\S+)/gim)]
    .map((match) => match[1])
    .filter((url) => {
      try {
        return new URL(url).origin === origin;
      } catch {
        return false;
      }
    });
  const queue = [
    ...declared,
    `${origin}/sitemap.xml`,
    `${origin}/sitemap_index.xml`,
    `${origin}/wp-sitemap.xml`,
  ];
  const visited = new Set<string>();
  // shortcut: inspect at most eight sitemap files; larger inventories need pagination.
  while (queue.length && visited.size < 8 && discovered.length < limit) {
    const next = queue.shift()!;
    if (visited.has(next)) continue;
    visited.add(next);
    const xml = await fetchText(next);
    if (!xml) continue;
    const entries = parseSitemapUrls(xml, origin);
    if (/<sitemapindex\b/i.test(xml)) {
      const taxonomy = entries.filter((url) =>
        /categor|taxonomy|product_cat/i.test(url),
      );
      queue.unshift(
        ...[
          ...taxonomy,
          ...entries.filter((url) => !taxonomy.includes(url)),
        ].slice(0, 8),
      );
    } else if (/<urlset\b/i.test(xml)) discovered.push(...entries);
  }
  const urls = [rootUrl, ...discovered.filter((url) => url !== rootUrl)];
  return { urls: [...new Set(urls)].slice(0, limit), blocked: false };
}

/**
 * Discovers a site's representative URLs (homepage + sitemap) and reads them.
 * Just URL discovery on top of readPages, which does the validated fetching.
 */
export async function readSite(
  domain: string,
  maxPages: number = MAX_PAGES,
): Promise<SiteReadResult> {
  const discovered = await discoverSiteUrls(domain, maxPages);
  if (discovered.blocked) {
    return { pages: [], blocked: true };
  }
  return readPages(discovered.urls, maxPages);
}
