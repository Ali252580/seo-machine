import { AppError } from "@/server/lib/errors";
import {
  ARTICLE_MIN_SECTIONS,
  ARTICLE_MIN_WORDS,
  inspectArticleDraft,
  isSupportedArticleHtml,
} from "@/shared/articleDraft";

/** Allow simple article elements and HTTP(S) links, without active content. */
export function validateArticleHtml(content: string) {
  if (!isSupportedArticleHtml(content)) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Article HTML contains unsupported tags or attributes.",
    );
  }
}

/** Basic publication floor; structure alone cannot establish editorial value. */
export function validateArticleDraftStructure(content: string) {
  const { wordCount, distinctSections } = inspectArticleDraft(content);
  if (
    wordCount < ARTICLE_MIN_WORDS ||
    distinctSections < ARTICLE_MIN_SECTIONS
  ) {
    throw new AppError(
      "VALIDATION_ERROR",
      "پیش‌نویس برای ذخیره به دست‌کم ۱۸۰ واژه و دو بخش با تیتر متفاوت نیاز دارد. متن و ارزش افزودهٔ آن را بازبینی کنید.",
    );
  }
}
