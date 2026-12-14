import { validateArticleHtml } from "@/server/features/wordpress/articleHtml";
import { clusterLinkUrlKey } from "@/shared/contentClusters";
import { inspectArticleDraft } from "@/shared/articleDraft";

export function isArticleNetworkError(error: unknown) {
  return (
    error instanceof TypeError &&
    /^(failed to fetch|load failed|networkerror when attempting to fetch resource\.?|network request failed)$/i.test(
      error.message,
    )
  );
}

/** Keep the evidence-rich prompt in history while showing its human request first. */
export function articleRequestSummary(text: string) {
  if (!text.includes("شواهد واقعی پیش از نگارش:")) return null;
  const match = /^برای کلمهٔ? «([^»]+)» و عنوان «([^»]+)»/.exec(text);
  return match ? { keyword: match[1], title: match[2] } : null;
}

/** Recognize a generated article even when an older reply used unsupported tags. */
export function articlePreviewHtml(text: string) {
  const html = text
    .trim()
    .replace(/^```(?:html)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  return /<h2(?:\s|>)/i.test(html) && /<p(?:\s|>)/i.test(html) ? html : null;
}

/** Only this subset is ready to save as a WordPress article. */
export function articleHtml(text: string) {
  const html = articlePreviewHtml(text);
  if (!html) return null;
  try {
    validateArticleHtml(html);
    return html;
  } catch {
    return null;
  }
}

export function requireGeneratedArticle(
  text: string,
  finishReason?: string,
  verifiedLinks?: readonly string[],
) {
  if (finishReason === "length") {
    throw new Error(
      "مدل پیش از تکمیل متن به سقف پاسخ رسید. موضوع را محدودتر کنید و دوباره بنویسید.",
    );
  }
  const html = articleHtml(text);
  if (!html)
    throw new Error(
      "مدل مقالهٔ قابل نمایش تولید نکرد؛ پاسخ خالی، توضیحی یا دارای قالب نامعتبر بود. پیش‌نویس قبلی حفظ شده است. دوباره تلاش کنید یا مدل را تغییر دهید.",
    );
  const { editorNotes, repeatedParagraphs } = inspectArticleDraft(html);
  if (editorNotes || repeatedParagraphs) {
    throw new Error(
      "پاسخ شامل یادداشت نگارش یا پاراگراف تکراری بود. پیش‌نویس قبلی حفظ شده است.",
    );
  }
  if (!verifiedLinks) return html;
  const allowed = new Map(
    verifiedLinks.flatMap((link) => {
      const key = clusterLinkUrlKey(link);
      return key ? [[key, new URL(link).href] as const] : [];
    }),
  );
  return html.replace(
    /<a href="([^"]+)">([\s\S]*?)<\/a>/gi,
    (_match, href: string, label: string) => {
      const key = clusterLinkUrlKey(href.replace(/&amp;/gi, "&"));
      const destination = key ? allowed.get(key) : undefined;
      if (!key || !destination) return label;
      allowed.delete(key);
      return `<a href="${destination.replace(/&/g, "&amp;")}">${label}</a>`;
    },
  );
}
