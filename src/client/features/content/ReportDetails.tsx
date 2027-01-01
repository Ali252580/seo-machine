import { planSchema, reference } from "@/shared/editorial";
import { z } from "zod";
import {
  claimCheck,
  article,
  assessment,
  critique,
  autoEdit,
} from "@/shared/liveWriting";
import type { writeReviewedArticle } from "@/serverFunctions/liveWriting";
type Success = Extract<
  Awaited<ReturnType<typeof writeReviewedArticle>>,
  { result: unknown }
>;
export type Saved = {
  answer: Success;
  source: string;
  html: string;
  plan?: z.infer<typeof planSchema>;
  references?: z.infer<typeof reference>[];
};

export const savedSchema = z.object({
  source: z.string(),
  plan: planSchema.optional(),
  references: z.array(reference).optional(),
  html: z.string(),
  answer: z.object({
    credits: z.number(),
    result: critique.extend({
      draft: article,
      ledger: z.array(claimCheck).default([]),
      automation: autoEdit.optional(),
      gate: z
        .enum(["human_review", "expert_review", "blocked", "needs_revision"])
        .default("needs_revision"),
      uncertain: z.boolean(),
      reviewCost: z.boolean().default(false),
      reviews: z.array(assessment).default([]),
    }),
    receipts: z.array(
      z.object({
        id: z.string(),
        model: z.string(),
        role: z.enum([
          "write",
          "critic",
          "specialist",
          "edit",
          "verify",
          "research",
          "claims",
          "seo",
        ]),
        input: z.number(),
        output: z.number(),
        cached: z.number(),
        usd: z.number(),
      }),
    ),
  }),
});
export function restore(k: string): Saved | undefined {
  try {
    return savedSchema.parse(JSON.parse(localStorage.getItem(k) ?? "null"));
  } catch {
    return undefined;
  }
}
export function ReportDetails({
  saved,
  storage,
}: {
  saved: Saved;
  storage: string;
}) {
  const report = saved.answer.result;
  const before = restore(storage + ":beforePatch");
  return (
    <>
      {report.automation?.before && (
        <details className="min-w-0">
          <summary className="cursor-pointer font-medium">
            مقایسهٔ قبل و بعد از اصلاح خودکار
          </summary>
          {report.automation.changed.map((id) => {
            const original = report.automation?.before;
            const text = (a?: Saved["answer"]["result"]["draft"]) =>
              id === "title"
                ? a?.title
                : id === "meta"
                  ? a?.meta
                  : a?.blocks.find((b) => b.id === id)?.text;
            const title =
              id === "title"
                ? "عنوان مقاله"
                : id === "meta"
                  ? "توضیح جست‌وجو"
                  : id === "B1"
                    ? "پاسخ آغازین"
                    : text(report.draft)?.split("\n")[0];
            return (
              <details key={id} className="my-2">
                <summary className="cursor-pointer break-words">
                  {title}
                </summary>
                <div className="space-y-2 whitespace-pre-line [overflow-wrap:anywhere]">
                  <strong>پیش از اصلاح</strong>
                  <p dir="auto">{text(original)}</p>
                  <strong>پس از اصلاح</strong>
                  <p dir="auto">{text(report.draft)}</p>
                </div>
              </details>
            );
          })}
        </details>
      )}
      {before && (
        <details>
          <summary className="cursor-pointer">
            مقایسه با نسخهٔ پیش از اصلاح
          </summary>
          {before.answer.result.draft.blocks.map((b, i) => (
            <div key={i} className="py-2">
              <strong>{b.id}</strong>
              {b.text === report.draft.blocks[i]?.text ? (
                " بدون تغییر"
              ) : (
                <>
                  <p>پیش از اصلاح</p>
                  <del>{b.text}</del>
                  <p>پس از اصلاح</p>
                  <ins>{report.draft.blocks[i]?.text}</ins>
                </>
              )}
            </div>
          ))}
        </details>
      )}{" "}
      <details>
        <summary className="cursor-pointer">
          متن تولیدشده، شواهد و گزارش مصرف
        </summary>
        {saved.answer.receipts.map((r) => (
          <p key={r.id}>
            <strong>
              {
                {
                  write: "نویسنده",
                  research: "ارزیابی تحقیق",
                  claims: "تطبیق ادعاها",
                  seo: "کنترل سئو",
                  critic: "منتقد",
                  specialist: "داور تخصصی",
                  edit: "ویراستار",
                  verify: "ارزیابی اصلاحات",
                }[r.role]
              }
            </strong>{" "}
            · ورودی {r.input.toLocaleString("fa-IR")} · خروجی{" "}
            {r.output.toLocaleString("fa-IR")} · هزینهٔ خام{" "}
            <bdi>{r.usd.toFixed(6)} USD</bdi>
          </p>
        ))}
        {saved.references?.length ? (
          <div className="my-3 space-y-2">
            {saved.references.map((s, i) => (
              <details key={s.url}>
                <summary className="cursor-pointer break-words">
                  <bdi>c{i + 1}</bdi> ·{" "}
                  <bdi>{new URL(s.url).hostname.replace(/^www\./, "")}</bdi> ·{" "}
                  {s.proof ? "خوانده‌شده" : "یادداشت دستی"}
                </summary>
                <a
                  className="link link-primary break-words"
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <bdi>{s.title || new URL(s.url).hostname}</bdi>
                </a>
                <p dir="auto">{s.note}</p>
              </details>
            ))}
          </div>
        ) : (
          <p className="whitespace-pre-line [overflow-wrap:anywhere]">
            {saved.source}
          </p>
        )}
        {report.draft.blocks.map((b) => (
          <div key={b.id}>
            <strong>
              {b.id} · {b.claimIds.join("، ")}
            </strong>
            <p className="whitespace-pre-line">{b.text}</p>
          </div>
        ))}
      </details>
    </>
  );
}
