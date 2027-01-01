import { WritingHistory } from "./WritingHistory";
import { ReportDetails, restore, savedSchema } from "./ReportDetails";
import { useState, useRef } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  pilotProject,
  grade,
  liveInput,
  toEditor,
  liveCap,
} from "@/shared/liveWriting";
import {
  applyBillingMarkupUsd,
  AUTUMN_SEO_DATA_CREDITS_PER_USD,
} from "@/shared/billing";
import {
  writeReviewedArticle,
  writingOptions,
} from "@/serverFunctions/liveWriting";
import type { ProjectEditorState } from "./useProjectEditor";
export function LiveWriting({ editor: e }: { editor: ProjectEditorState }) {
  const key = e.storageKey + ":review-v2";
  const [runId, setRunId] = useStoredRunId(key);
  const [saved, save] = useState(() => restore(key));
  const [source, change] = useState(saved?.source ?? "");
  const [notice, setNotice] = useState("");
  const options = useWritingOptions();
  const [deep, setDeep] = useState(false);
  const [revisionNote, note] = useState("");
  const [rerun, setRerun] = useState(false);
  const current = useRef(e);
  current.current = e;
  const sources = parseSourceNotes(source);
  const input = {
    projectId: e.projectId,
    mode: saved ? "quick" : deep ? "deep" : "standard",
    deepOptIn: deep,
    existing: saved?.answer.result.draft,
    title: e.title,
    keyword: e.keyword,
    brief: e.brief,
    sources,
  };
  const paused = !!options.data?.paused;
  const ready =
    !paused &&
    source.trim().split("\n").length === 2 &&
    liveInput.safeParse({
      ...input,
      requestId: "00000000-0000-4000-8000-000000000000",
    }).success;
  const mutation = useMutation({
    retry: false,
    mutationFn: async (patch: boolean = false) => {
      const requestId = crypto.randomUUID();
      if (saved && !patch)
        return writeReviewedArticle({
          data: liveInput.parse({ ...input, requestId }),
        });
      setRunId(requestId);
      try {
        localStorage.setItem(key + ":run", requestId);
      } catch {
        setNotice("ذخیرهٔ محلی در دسترس نیست.");
      }
      return writeReviewedArticle({
        data: liveInput.parse({
          ...input,
          requestId,
          ...(patch ? { mode: "patch", parent: runId, revisionNote } : {}),
        }),
      });
    },
    onSuccess(answer, patch) {
      if (!answer.result) {
        if (patch) {
          setRunId(runId);
          localStorage.setItem(key + ":run", runId);
        }
        setNotice(answer.error);
        return;
      }
      const html = toEditor(answer.result.draft);
      const value = { answer, source, html };

      save(value);
      setRerun(false);
      try {
        if (patch && saved)
          localStorage.setItem(key + ":beforePatch", JSON.stringify(saved));
        if (saved)
          localStorage.setItem(
            key + ":archive:" + Date.now(),
            JSON.stringify(saved),
          );
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        setNotice("فضای مرورگر کافی نیست. نتیجه را پیش از خروج نگه دارید.");
      }
      if (
        answer.result.verdict !== "block" &&
        (!saved || patch) &&
        !current.current.content &&
        current.current.brief === input.brief &&
        current.current.keyword === input.keyword &&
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
      <WritingMode paused={paused} deep={deep} saved={!!saved} />
      {runId && (
        <WritingHistory
          key={runId}
          id={runId}
          editor={e}
          hasReport={!!saved}
          restore={(json, recovered) => {
            try {
              const answer = savedSchema.shape.answer.parse(JSON.parse(json));
              const value = {
                answer,
                source: recovered,
                html: toEditor(answer.result.draft),
              };
              save(value);
              change(recovered);
              localStorage.setItem(key, JSON.stringify(value));
              setNotice("گزارش از سرور بازیابی شد.");
            } catch {
              setNotice("بازیابی کامل نشد.");
            }
          }}
        />
      )}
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
          <label className="flex items-start gap-2">
            <input
              className="checkbox checkbox-sm"
              type="checkbox"
              checked={deep}
              disabled={!options.data?.deep || mutation.isPending}
              onChange={(ev) => setDeep(ev.target.checked)}
            />
            {options.data?.deep
              ? "نقد عمیق با داور دوم در سقف تعیین‌شده"
              : "نقد عمیق در پایلوت استاندارد غیرفعال است."}
          </label>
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
              mutation.mutate(false);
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
            نتیجهٔ نقد متن تولیدشده ·{" "}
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
          {report.reviews.map((review, i) => (
            <details key={i} open={i === 0}>
              <summary className="cursor-pointer font-semibold">
                {i ? "داور تخصصی" : "منتقد مستقل"} ·{" "}
                {review.ratings.length === 6
                  ? grade(review.ratings) + " از ۱۰۰"
                  : "ناقص"}
              </summary>
              {review.ratings.map((r, j) => (
                <div className="py-2 border-b border-base-300" key={j}>
                  <b>
                    {r.axis} · {r.score} از ۵
                  </b>{" "}
                  <span>
                    {r.block} «{r.quote}»
                  </span>
                  <p>{r.reason}</p>
                </div>
              ))}
            </details>
          ))}
          {!report.reviews.length && <p>نمرهٔ معتبر شش‌محوره ثبت نشده است.</p>}
          <p>متای متن تولیدشده · {report.draft.meta}</p>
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
          {canRequestPatch(runId, key) && (
            <details>
              <summary className="cursor-pointer">
                اصلاح پیشنهادی نویسنده و نقد دوباره
              </summary>
              <p>
                یک نوبت برای نسخهٔ اولیه و بدون تغییر بخش قفل‌شده. حداکثر{" "}
                {Math.ceil(
                  applyBillingMarkupUsd(liveCap) *
                    AUTUMN_SEO_DATA_CREDITS_PER_USD,
                )}{" "}
                اعتبار. متن فعلی ویرایشگر جایگزین نمی‌شود.
              </p>
              <textarea
                aria-label="راهنمای اصلاح"
                className="textarea w-full"
                rows={5}
                value={revisionNote}
                maxLength={500}
                onChange={(ev) => note(ev.target.value)}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={
                  !ready ||
                  revisionNote.trim().length < 12 ||
                  mutation.isPending
                }
                onClick={() => mutation.mutate(true)}
              >
                {mutation.isPending ? "در حال اصلاح…" : "اصلاح و نقد همین نسخه"}
              </button>
            </details>
          )}
          {!rerun ? (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setRerun(true)}
            >
              نقد سریع متن تولیدشده
            </button>
          ) : (
            <p>
              فقط متن تولیدشده با GPT-5.4 و شواهد ذخیره‌شده نقد می‌شود. سقف{" "}
              {Math.ceil(
                applyBillingMarkupUsd(liveCap) *
                  AUTUMN_SEO_DATA_CREDITS_PER_USD,
              )}{" "}
              اعتبار.{" "}
              <button
                type="button"
                className="btn btn-sm"
                disabled={!ready || mutation.isPending}
                onClick={() => mutation.mutate(false)}
              >
                {mutation.isPending ? "در حال نقد…" : "اجرای نقد مستقل"}
              </button>
            </p>
          )}
          <ReportDetails saved={saved} storage={key} />
        </>
      )}
    </section>
  );
}
function useStoredRunId(key: string) {
  return useState(() => {
    try {
      return localStorage.getItem(key + ":run") ?? "";
    } catch {
      return "";
    }
  });
}
function parseSourceNotes(source: string) {
  const [one = "", two = ""] = source.trim().split("\n");
  return [one, two].map((row) => {
    const [url, ...rest] = row.trim().split(/\s+/);
    return { url, note: rest.join(" ") };
  });
}

function canRequestPatch(runId: string, key: string) {
  try {
    return !!runId && !localStorage.getItem(key + ":beforePatch");
  } catch {
    return false;
  }
}
function useWritingOptions() {
  return useQuery({
    queryKey: ["writing-options", pilotProject],
    queryFn: () => writingOptions({ data: { projectId: pilotProject } }),
    retry: false,
  });
}

function WritingMode({
  paused,
  deep,
  saved,
}: {
  paused: boolean;
  deep: boolean;
  saved: boolean;
}) {
  return (
    <>
      {" "}
      <h2 className="font-bold text-base">
        نگارش و نقد مستقل · نسخهٔ آزمایشی ۲
      </h2>
      <p className="text-sm" role="status">
        {paused
          ? "نگارش موقتاً متوقف است."
          : deep
            ? "نقد عمیق"
            : saved
              ? "بازبینی پیش‌نویس"
              : "حالت استاندارد"}
      </p>
      <p>
        OpenAI · نقد شش‌محوره با شاهد متنی · بدون جست‌وجوی وب یا ارسال خودکار به
        وردپرس
      </p>
    </>
  );
}
