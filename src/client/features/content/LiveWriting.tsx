import { z } from "zod";
import { useState, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  article,
  critique,
  liveInput,
  toEditor,
  liveCap,
} from "@/shared/liveWriting";
import {
  applyBillingMarkupUsd,
  AUTUMN_SEO_DATA_CREDITS_PER_USD,
} from "@/shared/billing";
import { writeReviewedArticle } from "@/serverFunctions/liveWriting";
import type { ProjectEditorState } from "./useProjectEditor";
type Success = Extract<
  Awaited<ReturnType<typeof writeReviewedArticle>>,
  { result: unknown }
>;
type Saved = { answer: Success; source: string; html: string };

const savedSchema = z.object({
  source: z.string(),
  html: z.string(),
  answer: z.object({
    credits: z.number(),
    result: critique.extend({ draft: article, uncertain: z.boolean() }),
    receipts: z.array(
      z.object({
        id: z.string(),
        model: z.string(),
        role: z.enum(["write", "critic"]),
        input: z.number(),
        output: z.number(),
        cached: z.number(),
        usd: z.number(),
      }),
    ),
  }),
});
function restore(k: string): Saved | undefined {
  try {
    return savedSchema.parse(JSON.parse(localStorage.getItem(k) ?? "null"));
  } catch {
    return undefined;
  }
}
export function LiveWriting({ editor: e }: { editor: ProjectEditorState }) {
  const key = e.storageKey + ":review-v2";
  const [saved, save] = useState(() => restore(key));
  const [source, change] = useState(saved?.source ?? "");
  const [notice, setNotice] = useState("");
  const current = useRef(e);
  current.current = e;
  const [one = "", two = ""] = source.trim().split("\n");
  const sources = [one, two].map((row) => {
    const [url, ...rest] = row.trim().split(/\s+/);
    return { url, note: rest.join(" ") };
  });
  const input = {
    projectId: e.projectId,
    title: e.title,
    keyword: e.keyword,
    brief: e.brief,
    sources,
  };
  const ready =
    source.trim().split("\n").length === 2 &&
    liveInput.safeParse({
      ...input,
      requestId: "00000000-0000-4000-8000-000000000000",
    }).success;
  const mutation = useMutation({
    retry: false,
    mutationFn: async () =>
      writeReviewedArticle({
        data: liveInput.parse({ ...input, requestId: crypto.randomUUID() }),
      }),
    onSuccess(answer) {
      if (!answer.result) {
        setNotice(answer.error);
        return;
      }
      const html = toEditor(answer.result.draft);
      const value = { answer, source, html };
      save(value);
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        setNotice("فضای مرورگر کافی نیست. نتیجه را پیش از خروج نگه دارید.");
      }
      if (
        answer.result.verdict !== "block" &&
        !current.current.content &&
        current.current.title === input.title &&
        current.current.storageKey === e.storageKey
      ) {
        current.current.setContent(html);
        current.current.setGeneration(undefined);
      }
    },
  });
  const report = saved?.answer.result;
  return (
    <section
      className="space-y-3 rounded-xl border border-primary/30 bg-base-100 p-4 text-sm leading-7"
      dir="rtl"
    >
      <h2 className="font-bold text-base">نگارش و نقد مستقل · نسخهٔ ۲</h2>
      <p>
        یک ارائه‌دهنده، نقش‌های مستقل OpenAI · بدون جست‌وجوی وب و ارسال خودکار
        به وردپرس
      </p>
      {!saved ? (
        <>
          <p>
            عنوان، عبارت هدف و یادداشت نگارش را در فرم مقاله تکمیل کنید. در هر
            خط نشانی یک منبع عمومی و سپس خلاصهٔ شاهد را بنویسید. خلاصه‌ها را
            خودتان بررسی کنید. نشانی‌ها واکشی نمی‌شوند.
          </p>
          <textarea
            className="textarea w-full leading-7"
            rows={5}
            aria-label="دو شاهد بررسی‌شده"
            value={source}
            disabled={mutation.isPending}
            onChange={(ev) => change(ev.target.value)}
          />
          <p>
            نویسنده GPT-5.4 و منتقد GPT-5.4 mini · سقف{" "}
            {Math.ceil(
              applyBillingMarkupUsd(liveCap) * AUTUMN_SEO_DATA_CREDITS_PER_USD,
            ).toLocaleString("fa-IR")}{" "}
            اعتبار
          </p>
          {!e.canGenerateFromReview ? (
            <p>
              ابتدا بررسی موضوع و تصمیم دربارهٔ صفحه‌های مشابه را تکمیل کنید.
            </p>
          ) : e.content ? (
            <p>برای حفظ متن، نگارش فقط روی پیش‌نویس خالی انجام می‌شود.</p>
          ) : !ready ? (
            <p>
              یادداشت حداقل ۱۰ نویسه و دو شاهد از دو دامنهٔ مختلف با خلاصهٔ ۲۵
              تا ۴۸۰ نویسه لازم است.
            </p>
          ) : null}
          <button
            type="button"
            className="btn btn-primary"
            disabled={
              !!e.content ||
              !ready ||
              e.controlsBusy ||
              !e.canGenerateFromReview ||
              mutation.isPending
            }
            onClick={() => {
              setNotice("");
              mutation.mutate();
            }}
          >
            {mutation.isPending
              ? "در حال نگارش و داوری…"
              : "تولید و بررسی مقاله با OpenAI"}
          </button>
        </>
      ) : null}
      <p role="status">
        {notice ||
          (mutation.isError
            ? "درخواست کامل نشد. دسترسی، موجودی و وضعیت اجرا را بررسی کنید."
            : "")}
      </p>
      {saved && report && (
        <>
          <strong>
            {report.verdict === "block"
              ? "تأیید مسدود است"
              : report.verdict === "revise"
                ? "نیازمند ویرایش"
                : "در انتظار بازبینی انسانی"}
          </strong>
          <p>
            {saved.answer.receipts.map((r) => r.model).join(" / ")} · مصرف{" "}
            {saved.answer.credits} اعتبار
          </p>
          <p>توضیحات متا · {report.draft.meta}</p>
          {saved.html !== e.content && (
            <p>نقد مربوط به نسخهٔ تولیدشده است و متن فعلی با آن تفاوت دارد.</p>
          )}
          {report.uncertain && (
            <p>نقد کامل یا قابل تطبیق نیست. بازبینی دستی لازم است.</p>
          )}
          {report.findings.map((f, i) => (
            <div key={i} className="border-s-2 border-warning ps-3">
              <strong>
                {f.block} · «{f.quote}»
              </strong>
              <p>{f.reason}</p>
            </div>
          ))}
          <details>
            <summary className="cursor-pointer">
              نسخهٔ اولیه، شواهد و گزارش مصرف
            </summary>
            {saved.answer.receipts.map((r) => (
              <p key={r.id}>
                <bdi>{r.model}</bdi> · ورودی {r.input} · خروجی {r.output} ·
                هزینهٔ خام <bdi>{r.usd.toFixed(6)} USD</bdi>
              </p>
            ))}
            <p className="whitespace-pre-line [overflow-wrap:anywhere]">
              {saved.source}
            </p>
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
      )}
    </section>
  );
}
