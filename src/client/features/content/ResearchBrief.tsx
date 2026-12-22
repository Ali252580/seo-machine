import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { answerResearchQuestion } from "@/serverFunctions/webResearch";
import {
  researchDestinations,
  type ResearchPage,
} from "@/shared/researchDigest";
import { LoadingStatus } from "@/client/components/LoadingStatus";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import type { Reading } from "./researchQueries";

function Citation({
  source,
  id,
}: {
  source: Reading["references"][number];
  id: number;
}) {
  return (
    <a
      className="link link-primary break-all"
      href={source.url}
      target="_blank"
      rel="noopener noreferrer"
      title={source.title}
    >
      <bdi dir="ltr">
        [{id.toLocaleString("fa-IR")}]{" "}
        {new URL(source.url).hostname.replace(/^www\./, "")}
      </bdi>
    </a>
  );
}
export function ResearchBrief({
  projectId,
  keyword,
  reading,
  provider,
  domain = "",
  pages = [],
}: {
  projectId: string;
  keyword: string;
  reading: Reading;
  provider?: "openai" | "project";
  domain?: string;
  pages?: ResearchPage[];
}) {
  const client = useQueryClient();
  const refs = reading.references;
  const topics = researchDestinations(domain, keyword, pages, reading.topics);
  const sources = refs.map(({ url, title, excerpt }, i) => ({
    url,
    title,
    excerpt: [
      excerpt,
      ...topics.flatMap((t) =>
        t.evidence.filter((p) => p.source === i + 1).map((p) => p.text),
      ),
    ]
      .join("\n")
      .slice(0, 1800),
  }));
  const answer = useQuery({
    queryKey: ["researchAnswer", projectId, keyword, sources],
    enabled: false,
    retry: false,
    queryFn: async () => {
      try {
        return await answerResearchQuestion({
          data: { projectId, keyword, sources },
        });
      } finally {
        void client.invalidateQueries({ queryKey: ["billing-account"] });
      }
    },
  });
  return (
    <section
      aria-label="پژوهش مستند"
      className="min-w-0 space-y-3 rounded-xl border border-base-300 bg-base-100 p-3 text-sm leading-7"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">پژوهش مستند · {keyword}</h3>
        <span className="text-xs">
          {provider &&
            (provider === "openai"
              ? "جست‌وجوی وب OpenAI · "
              : "رقبای پروژه · ")}
          {refs.length.toLocaleString("fa-IR")} منبع از{" "}
          {reading.attempted.toLocaleString("fa-IR")} صفحه
        </span>
      </header>
      {!!refs.length && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
          {refs.map((r, i) => (
            <Citation key={r.url} id={i + 1} source={r} />
          ))}
        </div>
      )}
      {refs.length < 2 ? (
        <p role="status">
          برای جمع‌بندی، متن مرتبط از دست‌کم دو دامنهٔ جدا لازم است.
        </p>
      ) : (
        <>
          {answer.data?.length ? (
            <ol className="space-y-2">
              {answer.data.map(({ answer: text, quote, source }) => (
                <li key={text} className="break-words">
                  {text} <Citation source={refs[source - 1]} id={source} />
                  <details className="text-xs">
                    <summary className="cursor-pointer">متن شاهد</summary>
                    <blockquote dir="auto">{quote}</blockquote>
                  </details>
                </li>
              ))}
            </ol>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={answer.isFetching}
                onClick={() => void answer.refetch({ cancelRefetch: false })}
              >
                {answer.isFetching ? (
                  <LoadingStatus>بررسی شواهد…</LoadingStatus>
                ) : (
                  "جمع‌بندی با ارجاع"
                )}
              </button>
              <span className="text-xs">
                از اعتبار هوش مصنوعی استفاده می‌کند.
              </span>
            </div>
          )}
          {answer.error ? (
            <p role="alert">{getStandardErrorMessage(answer.error)}</p>
          ) : answer.data?.length === 0 ? (
            <p role="status">
              جمع‌بندی قابل استناد آماده نشد. گزیده‌ها را بررسی کنید.
            </p>
          ) : null}
        </>
      )}
      {topics.length > 0 && (
        <div>
          <h4 className="font-medium">موضوعات مشترک منابع</h4>
          <p className="text-xs text-base-content/70">
            تعداد منابع نشان می‌دهد چند سایت به موضوع پرداخته‌اند. نظرشان ممکن
            است متفاوت باشد.
          </p>
          {topics.map(({ term, page, evidence }) => (
            <details key={term} className="border-t border-base-200 py-1">
              <summary className="cursor-pointer break-words">
                {term} · {evidence.length.toLocaleString("fa-IR")} منبع{" "}
                {page
                  ? " · " + page.title
                  : domain
                    ? " · نیازمند بررسی پوشش"
                    : ""}
              </summary>
              {evidence.map((p) => (
                <blockquote
                  dir="auto"
                  key={p.source}
                  className="my-2 break-words border-s-2 border-primary/30 ps-2 text-xs leading-6"
                >
                  <span className="block font-medium">{p.heading}</span>
                  {p.text}{" "}
                  <Citation source={refs[p.source - 1]} id={p.source} />
                </blockquote>
              ))}
              {page && (
                <Link
                  className="link link-primary"
                  to="/p/$projectId/content"
                  params={{ projectId }}
                  search={{
                    page: page.url,
                    title: page.title,
                    keyword: page.title.slice(0, 100),
                  }}
                >
                  بازبینی صفحهٔ مرتبط
                </Link>
              )}
            </details>
          ))}
        </div>
      )}
      {domain && refs.length > 0 && (
        <details>
          <summary className="cursor-pointer">گزیدهٔ منابع</summary>
          {refs.map((r, i) => (
            <div key={r.url} className="my-2">
              <Citation source={r} id={i + 1} />
              <p dir="auto" className="break-words text-xs leading-6">
                {r.excerpt.slice(0, 360)}
              </p>
            </div>
          ))}
        </details>
      )}
    </section>
  );
}
