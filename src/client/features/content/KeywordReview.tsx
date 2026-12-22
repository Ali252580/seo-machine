import {
  keywordEvidence,
  type EvidenceInput,
  type Extract,
} from "./articleKeywordAudit";
import type { inspectArticleDraft } from "@/shared/articleDraft";
import type { researchContentTarget } from "@/serverFunctions/contentResearch";

export type ReviewSources = {
  evidence?: Awaited<ReturnType<typeof researchContentTarget>>;
  references?: readonly Extract[];
  targetPage?: string;
};
type Props = ReviewSources & {
  keyword: string;
  title: string;
  structure: ReturnType<typeof inspectArticleDraft>;
};
const num = (value: number) =>
  value.toLocaleString("fa-IR", { maximumFractionDigits: 2 });
export function KeywordReview({
  keyword,
  title,
  structure,
  evidence,
  references,
  targetPage,
}: Props) {
  if (!keyword.trim()) return null;
  const search = evidence?.searchConsole;
  const connected = search?.status === "connected";
  const input: EvidenceInput = {
    keyword,
    aliases: evidence?.synonyms,
    rows: connected ? search.rows : [],
    ideas: evidence?.googleIdeas,
    currentPageText: evidence?.existingPage?.text,
    sources: references,
  };
  const audit = keywordEvidence(input);
  const headings = structure.outline
    .filter((h) => h.level === 2)
    .flatMap((h) => audit.matchHeading(h.title) ?? []);
  return (
    <section className="min-w-0 space-y-2 rounded-lg border border-base-300 p-3 break-words">
      <h3 className="font-semibold">
        عبارت هدف · <bdi>{keyword}</bdi>
      </h3>
      <p>
        {audit.mentions(title)
          ? "موضوع در عنوان دیده شد."
          : "ارتباط عنوان و عبارت هدف را بررسی کنید."}{" "}
        {audit.mentions(structure.text.slice(0, 280))
          ? "موضوع در ابتدای متن دیده شد."
          : "بررسی کنید که ابتدای متن به سؤال اصلی پاسخ می‌دهد."}
      </p>
      {audit.rows.length > 0 ? (
        <>
          <h4 className="font-medium">
            سرچ کنسول · سه ماه اخیر ·{" "}
            {targetPage ? "همین صفحه" : "عبارت و صفحه"}
          </h4>
          <ul className="space-y-2">
            {audit.rows.slice(0, 5).map((row) => (
              <li
                className="rounded-lg bg-base-200/50 p-2"
                key={JSON.stringify(row.keys)}
              >
                <bdi>{row.keys?.[0]}</bdi>
                {!targetPage && /^https?:\/\//i.test(row.keys![1]) && (
                  <>
                    {" "}
                    ·{" "}
                    <a
                      className="link"
                      href={row.keys![1]}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={row.keys![1]}
                    >
                      صفحهٔ نتیجه
                    </a>
                  </>
                )}
                <div className="text-xs leading-6">
                  {num(row.impressions)} نمایش · {num(row.clicks)} کلیک · نرخ
                  کلیک {num((100 * row.clicks) / row.impressions)}٪
                  {typeof row.position === "number" &&
                    row.position > 0 &&
                    " · میانگین جایگاه " + num(row.position)}
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-xs">
          {!evidence
            ? "برای دریافت شواهد این پروژه، «بررسی موضوع» را بزنید."
            : connected
              ? "در نمونهٔ گزارش، ردیف مرتبطی برای این موضوع پیدا نشد."
              : "دادهٔ سرچ کنسول برای این بررسی در دسترس نیست."}
        </p>
      )}
      {audit.ideas.length > 0 && (
        <p>
          پیشنهادهای گوگل ·{" "}
          {audit.ideas
            .slice(0, 4)
            .map((i) => i.phrase)
            .join("، ")}
        </p>
      )}
      {audit.hasEvidence && headings.length > 0 && (
        <details>
          <summary className="cursor-pointer font-medium">
            تطبیق تیترها با شواهد ·{" "}
            {num(headings.filter((h) => !h.best).length)} مورد بدون واژهٔ مشترک
          </summary>
          <p className="text-xs leading-6 text-base-content/70">
            فقط واژه‌های مشترکِ فراتر از موضوع اصلی بررسی می‌شوند. این تطبیق،
            معنی یا صحت ادعا را تأیید نمی‌کند. تیترهای بدون تطبیق را با منابع و
            نیاز خواننده بسنجید.
          </p>
          <ul>
            {headings.map((h, i) => (
              <li key={h.title + i} className="border-t border-base-300 py-2">
                {h.title}
                <div className="text-xs leading-6">
                  {h.best
                    ? h.best.words.join("، ") + " · " + h.best.label
                    : "تطبیقی در داده‌های بررسی‌شده پیدا نشد."}
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
