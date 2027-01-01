import { PatchLine } from "./PatchLine";
import { WritingVerdict } from "./WritingVerdict";
import { EditorialPlan, type Prepared } from "./EditorialPlan";
import { WritingHistory } from "./WritingHistory";
import { ReportDetails, restore, savedSchema } from "./ReportDetails";
import { useState, useRef } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { liveInput, toEditor, liveCap } from "@/shared/liveWriting";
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
  const options = useWritingOptions(e.projectId);
  const [confirmed, approve] = useState<Prepared>();
  const prepared =
    confirmed?.key === e.planKey &&
    confirmed.plan.revision === String(e.topicReview.submittedAt)
      ? confirmed
      : undefined;
  const [line, selectLine] = useState("B1.0");
  const [block, index] = line.split(".");
  const target = { block, line: Number(index) };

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
            ? { mode: "patch", parent: runId, revisionNote, target }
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
        !saved &&
        !patch &&
        !e.targetPage &&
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
  if ((!options.data?.enabled || !e.project) && !saved && !runId) return null;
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
              key={e.projectId + ":" + e.keyword}
              e={e}
              prepared={prepared}
              approve={approve}
            />
          </fieldset>
          <p>
            نگارش و نقد مستقل · حداکثر{" "}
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
          {plan && canRequestPatch(runId, key) && (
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
  return source
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((row) => {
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
function useWritingOptions(projectId: string) {
  return useQuery({
    queryKey: ["writing-options", projectId],
    queryFn: () => writingOptions({ data: { projectId } }),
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
      <p>نقد در شش معیار همراه با نمونهٔ متن. مقاله به وردپرس ارسال نمی‌شود.</p>
    </>
  );
}

function prepareRun({
  e,
  saved,
  source,
  prepared,
  deep,
  options,
}: {
  e: ProjectEditorState;
  saved: ReturnType<typeof restore>;
  source: string;
  prepared?: Prepared;
  deep: boolean;
  options: ReturnType<typeof useWritingOptions>;
}) {
  const sources =
    saved?.references ?? prepared?.sources ?? parseSourceNotes(source);
  const plan = saved?.plan ?? prepared?.plan;

  const input = {
    projectId: e.projectId,
    mode: saved ? "quick" : deep ? "deep" : "standard",
    deepOptIn: deep,
    existing: saved?.answer.result.draft,
    title: e.title,
    keyword: e.keyword,
    brief: e.brief,
    sources,
    plan,
  };
  const paused = !!options.data?.paused;
  const ready =
    !paused &&
    !!plan &&
    !!options.data?.enabled &&
    liveInput.safeParse({
      ...input,
      requestId: "00000000-0000-4000-8000-000000000000",
    }).success;
  return { plan, sources, input, ready, paused };
}
