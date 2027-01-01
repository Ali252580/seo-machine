import { PatchPreview } from "./PatchPreview";
import { goalsFor } from "./WritingControls";
import { PatchLine } from "./PatchLine";
import { WritingVerdict } from "./WritingVerdict";
import { EditorialPlan, type Prepared } from "./EditorialPlan";
import { WritingHistory } from "./WritingHistory";
import { ReportDetails, restore, savedSchema } from "./ReportDetails";
import { useState, useRef } from "react";
import {
  useStoredRunId,
  prepareRun,
  canRequestPatch,
  useWritingOptions,
  WritingMode,
} from "./writingSession";
import { useMutation } from "@tanstack/react-query";
import { liveInput, toEditor, liveCap } from "@/shared/liveWriting";
import {
  applyBillingMarkupUsd,
  AUTUMN_SEO_DATA_CREDITS_PER_USD,
} from "@/shared/billing";
import { writeReviewedArticle } from "@/serverFunctions/liveWriting";
import type { ProjectEditorState } from "./useProjectEditor";
export function LiveWriting({ editor: e }: { editor: ProjectEditorState }) {
  const key = e.storageKey + ":review-v2";
  const [runId, setRunId] = useStoredRunId(key);
  const [saved, save] = useState(() => restore(key));
  const [source, change] = useState(saved?.source ?? "");
  const [suggestion, setSuggestion] = useState<{
    before: NonNullable<ReturnType<typeof restore>>;
    after: NonNullable<ReturnType<typeof restore>>;
    base: string;
  }>();
  const [notice, setNotice] = useState("");
  const options = useWritingOptions(e.projectId);
  const [confirmed, approve] = useState<Prepared>();
  const prepared =
    confirmed?.key === e.planKey &&
    confirmed.plan.revision === String(e.topicReview.submittedAt)
      ? confirmed
      : undefined;
  const [line, selectLine] = useState("B1.0");
  const target = patchTarget(line);
  const [deep, setDeep] = useState(false);
  const [revisionNote, note] = useState("");
  const [rerun, setRerun] = useState(false);
  const current = useRef(e);
  current.current = e;
  const { plan, sources, input, ready, paused } = prepareRun({
    saved,
    e,
    source,
    prepared,
    deep,
    options,
  });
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
          ...(patch
            ? {
                mode: "patch",
                plan: saved?.plan,
                parent: runId,
                revisionNote:
                  revisionNote.slice(0, 420) +
                  " دامنهٔ واژهٔ کل متن " +
                  goalsFor(e).minWords +
                  " تا " +
                  goalsFor(e).maxWords,
                target,
              }
            : {}),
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
      const html = toEditor(answer.result.draft, plan, sources);
      const value = {
        answer,
        source: sources.map((s) => s.url + " " + s.note).join("\n"),
        html,
        plan,
        references: sources,
      };

      if (patch && saved) {
        setSuggestion({ before: saved, after: value, base: e.content });
        setRerun(false);
        return;
      }
      save(value);
      setRerun(false);
      try {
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
        !saved &&
        !patch &&
        !e.targetPage &&
        !current.current.content &&
        current.current.planKey === e.planKey &&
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
  if ((!options.data?.enabled || !e.project) && !saved && !runId) return null;
  return (
    <section
      id="article-review"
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
          pending={mutation.isPending}
          restore={(json, recovered, recoveredPlan, refs) => {
            try {
              const answer = savedSchema.shape.answer.parse(JSON.parse(json));
              const value = {
                answer,
                source: recovered,
                html: toEditor(answer.result.draft, recoveredPlan, refs),
                plan: recoveredPlan,
                references: refs,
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
          <fieldset disabled={mutation.isPending} className="min-w-0">
            <EditorialPlan
              key={[
                e.projectId,
                e.keyword,
                goalsFor(e).type,
                e.settings.language,
              ].join(":")}
              e={e}
              researchEnabled={!!options.data?.research && !paused}
              prepared={prepared}
              approve={approve}
            />
          </fieldset>
          <p>
            نگارش، نقد و اصلاح خودکار · حداکثر{" "}
            {Math.ceil(
              applyBillingMarkupUsd(liveCap) * AUTUMN_SEO_DATA_CREDITS_PER_USD,
            ).toLocaleString("fa-IR")}{" "}
            اعتبار
          </p>
          {options.data?.deep && (
            <label className="flex items-start gap-2">
              <input
                className="checkbox checkbox-sm"
                type="checkbox"
                checked={deep}
                disabled={mutation.isPending}
                onChange={(ev) => setDeep(ev.target.checked)}
              />
              نقد عمیق با داور دوم در همین سقف
            </label>
          )}
          {!e.canGenerateFromReview ? (
            <p>
              ابتدا بررسی موضوع و تصمیم دربارهٔ صفحه‌های مشابه را تکمیل کنید.
            </p>
          ) : e.content ? (
            <p>برای حفظ متن، نگارش فقط روی پیش‌نویس خالی انجام می‌شود.</p>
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
              ? "در حال نگارش و بازبینی…"
              : "تولید و بررسی مقاله"}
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
          {e.content && saved.html !== e.content ? (
            <details>
              <summary className="cursor-pointer font-semibold">
                نقد نسخهٔ اولیه · متن ویرایش‌شده جداست
              </summary>
              <WritingVerdict saved={saved} content={e.content} />
            </details>
          ) : (
            <WritingVerdict saved={saved} content={e.content} />
          )}
          {suggestion && (
            <PatchPreview
              {...{
                suggestion,
                e,
                save,
                setNotice,
                setSuggestion,
                storage: key,
              }}
            />
          )}
          {!suggestion && plan && canRequestPatch(runId, key) && (
            <PatchLine
              report={report}
              plan={plan}
              line={line}
              selectLine={selectLine}
              ready={ready}
              pending={mutation.isPending}
              revisionNote={revisionNote}
              note={note}
              request={() => mutation.mutate(true)}
            />
          )}
          {plan && !rerun ? (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setRerun(true)}
            >
              نقد سریع متن تولیدشده
            </button>
          ) : !plan ? (
            <p>
              نسخهٔ قدیمی قابل مشاهده است. برای اجرای جدید طرح را دوباره بررسی
              کنید.
            </p>
          ) : (
            <p>
              متن تولیدشده بر اساس شواهد ذخیره‌شده نقد می‌شود. سقف{" "}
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

function patchTarget(line: string) {
  const [block, index] = line.split(".");
  const target = {
    block,
    line: index === "all" ? 0 : Number(index),
    section: index === "all",
  };

  return target;
}
