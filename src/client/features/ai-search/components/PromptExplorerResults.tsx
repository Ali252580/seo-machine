import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Globe,
  XCircle,
} from "lucide-react";
import { MarkdownAnswer } from "@/client/features/ai-search/components/MarkdownAnswer";
import {
  formatModelLabel,
  getModelAccent,
} from "@/client/features/ai-search/platformLabels";
import { PageName } from "@/client/components/table/PageName";
import type {
  PromptExplorerCitation,
  PromptExplorerModelResult,
  PromptExplorerResult,
} from "@/types/schemas/ai-search";

type Props = {
  result: PromptExplorerResult;
};

export function PromptExplorerResults({ result }: Props) {
  const answers = result.results.filter((row) => row.status !== "error");
  const evaluated = answers.filter((row) => row.brandMentioned != null);
  const mentions = evaluated.filter((row) => row.brandMentioned).length;

  return (
    <div className="space-y-4 wrap-anywhere">
      <section className="rounded-2xl border border-base-300 bg-base-100 p-4 space-y-3">
        <h2 className="text-sm font-bold">
          {answers.length.toLocaleString("fa")} پاسخ از{" "}
          {result.results.length.toLocaleString("fa")} مدل
        </h2>
        {result.highlightBrand && evaluated.length > 0 && (
          <p className="text-sm">
            نام «<bdi>{result.highlightBrand}</bdi>» در{" "}
            {mentions.toLocaleString("fa")} از{" "}
            {evaluated.length.toLocaleString("fa")} پاسخ بررسی‌شده آمده است.
          </p>
        )}
        <nav className="flex flex-wrap gap-2" aria-label="رفتن به پاسخ مدل">
          {result.results.map((row, i) => (
            <a
              className="min-h-11 inline-flex gap-2 items-center rounded-xl border border-base-300 bg-base-100 px-3 text-xs hover:border-primary"
              key={row.model}
              href={"#model-answer-" + i}
            >
              <bdi>{formatModelLabel(row.model)}</bdi>
              {row.status === "error"
                ? "خطا"
                : row.brandMentioned === true
                  ? "✓ اشاره شد"
                  : row.brandMentioned === false
                    ? "اشاره نشد"
                    : "پاسخ"}
            </a>
          ))}
        </nav>
      </section>
      {result.results.map((modelResult, i) => (
        <div
          key={modelResult.model}
          id={"model-answer-" + i}
          className="scroll-mt-4"
        >
          <ModelResultCard
            modelResult={modelResult}
            highlightBrand={result.highlightBrand}
          />
        </div>
      ))}
    </div>
  );
}

function ModelResultCard({
  modelResult,
  highlightBrand,
}: {
  modelResult: PromptExplorerModelResult;
  highlightBrand: string | null;
}) {
  const accent = getModelAccent(modelResult.model);

  if (modelResult.status === "error") {
    return (
      <article
        className={`overflow-hidden rounded-r-lg border border-base-300 border-l-4 ${accent.border} bg-base-100`}
      >
        <ModelHeader
          model={modelResult.model}
          tokens={null}
          webSearch={false}
          brandMentioned={null}
          highlightBrand={null}
          status="error"
        />
        <div className="flex items-start gap-2 px-5 py-4 text-sm text-error">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{modelResult.message}</span>
        </div>
      </article>
    );
  }

  return (
    <article
      className={`overflow-hidden rounded-r-lg border border-base-300 border-l-4 ${accent.border} bg-base-100`}
    >
      <ModelHeader
        model={modelResult.model}
        tokens={modelResult.outputTokens}
        webSearch={modelResult.webSearch}
        brandMentioned={modelResult.brandMentioned}
        highlightBrand={highlightBrand}
        status="success"
      />

      <div className="px-5 py-5">
        <p className="text-xs leading-6 mb-3">
          DataForSEO · <bdi>{modelResult.modelName ?? modelResult.model}</bdi> ·{" "}
          {modelResult.cached ? "ذخیره‌شده · " : ""}
          {modelResult.observedAt
            ? new Date(modelResult.observedAt).toLocaleString("fa-IR", {
                timeZone: "Asia/Tehran",
              })
            : "زمان مشاهده نامشخص"}{" "}
          · موقعیت کاربر تأیید نشده است
        </p>
        <MarkdownAnswer text={modelResult.text} />
      </div>

      {modelResult.citations.length > 0 ? (
        <CitationsList
          citations={modelResult.citations}
          highlightBrand={highlightBrand}
        />
      ) : null}

      {modelResult.fanOutQueries.length > 0 ? (
        <div className="border-t border-base-200 px-5 py-3">
          <p className="mb-2 text-xs font-medium uppercase tracking-wider text-base-content/50">
            عبارت‌های مرتبط بررسی‌شده
          </p>
          <div className="flex flex-wrap gap-1.5">
            {modelResult.fanOutQueries.map((query, index) => (
              <span
                key={`${query}-${index}`}
                className="rounded-full border border-base-300 px-2.5 py-0.5 text-xs text-base-content/70"
              >
                {query}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </article>
  );
}

function CitationsList({
  citations,
  highlightBrand,
}: {
  citations: PromptExplorerCitation[];
  highlightBrand: string | null;
}) {
  const [expanded, setExpanded] = useState(false);

  const visible = expanded ? citations : citations.slice(0, 3);
  const remaining = citations.length - visible.length;

  return (
    <div className="border-t border-base-200 bg-base-200/30 px-5 py-3">
      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-base-content/50">
        منابع پاسخ ({citations.length.toLocaleString("fa")})
      </p>
      <ul className="space-y-1.5">
        {visible.map((citation, index) => (
          <li
            key={`${citation.url}-${index}`}
            className="flex items-start gap-2 text-sm"
          >
            <span className="mt-1 size-1 shrink-0 rounded-full bg-base-content/30" />
            <a
              href={citation.url}
              target="_blank"
              rel="noreferrer"
              className={`link inline-flex items-start gap-1 ${
                citation.matchedBrand ? "link-primary font-medium" : ""
              }`}
            >
              <span className="break-all">
                <PageName url={citation.url} title={citation.title} />
              </span>
              <ExternalLink className="mt-1 size-3 shrink-0" />
            </a>
            {citation.matchedBrand && highlightBrand ? (
              <span className="badge badge-primary badge-xs">
                {highlightBrand}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      {citations.length > 3 ? (
        <button
          type="button"
          onClick={() => setExpanded((current) => !current)}
          className="mt-1.5 text-xs text-base-content/50 hover:text-base-content"
        >
          {expanded
            ? "نمایش کمتر"
            : remaining.toLocaleString("fa") + " منبع دیگر"}
        </button>
      ) : null}
    </div>
  );
}

function ModelHeader({
  model,
  tokens,
  webSearch,
  brandMentioned,
  highlightBrand,
  status,
}: {
  model: PromptExplorerModelResult["model"];
  tokens: number | null;
  webSearch: boolean;
  brandMentioned: boolean | null;
  highlightBrand: string | null;
  status: "success" | "error";
}) {
  const accent = getModelAccent(model);
  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-base-200 bg-base-200/40 px-5 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`size-2 rounded-full ${accent.dot}`} />
        <h3 className="text-sm font-semibold">{formatModelLabel(model)}</h3>

        {status === "error" ? (
          <span className="badge badge-error badge-sm">خطا</span>
        ) : null}
        <BrandMentionBadge
          mentioned={brandMentioned}
          highlightBrand={highlightBrand}
        />
        {webSearch ? (
          <span className="inline-flex items-center gap-1 text-xs text-base-content/60">
            <Globe className="size-3" />
            جست‌وجوی وب
          </span>
        ) : null}
      </div>
      {tokens != null ? (
        <span className="text-xs tabular-nums text-base-content/50">
          {tokens.toLocaleString("fa-IR")} توکن
        </span>
      ) : null}
    </header>
  );
}

function BrandMentionBadge({
  mentioned,
  highlightBrand,
}: {
  mentioned: boolean | null;
  highlightBrand: string | null;
}) {
  if (mentioned == null || !highlightBrand) return null;
  if (mentioned) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-xs font-medium text-success">
        <CheckCircle2 className="size-3" />
        {highlightBrand}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-base-200 px-2 py-0.5 text-xs text-base-content/60">
      <XCircle className="size-3" />
      بدون اشاره به <bdi>{highlightBrand}</bdi>
    </span>
  );
}
