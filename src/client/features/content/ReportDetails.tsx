import { planSchema, reference } from "@/shared/editorial";
import { z } from "zod";
import { article, assessment, critique } from "@/shared/liveWriting";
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
        role: z.enum(["write", "critic", "specialist"]),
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
                { write: "نویسنده", critic: "منتقد", specialist: "داور تخصصی" }[
                  r.role
                ]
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
