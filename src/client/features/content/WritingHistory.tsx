import { useQuery, useMutation } from "@tanstack/react-query";
import { useWritingEvents } from "./useWritingEvents";
import { useState, useRef } from "react";
import { manageWriting } from "@/serverFunctions/liveWriting";
import { draftHtml, toEditor, type Article } from "@/shared/liveWriting";
import type { Plan } from "@/shared/editorial";
import type { LiveInput } from "@/shared/liveWriting";
import { writingChecks } from "@/shared/writingChecks";
import type { ProjectEditorState } from "./useProjectEditor";
const phaseNames: Record<string, string> = {
  reserved: "ثبت درخواست",
  writing: "نگارش",
  critic: "نقد مستقل",
  research: "بررسی پوشش پژوهش",
  claims: "تطبیق ادعاها",
  seo: "کنترل ساختار و سئو",
  edit: "اصلاح خودکار",
  verify: "بررسی اصلاحات",
  specialist: "بازبینی تخصصی",
  finished: "پایان",
  paused: "توقف برای بررسی",
  cancelled: "لغو شد",
  edited: "ویرایش دستی",
  reading: "خواندن متن",
  cancel: "درخواست لغو",
};
type Action = Parameters<typeof manageWriting>[0]["data"]["action"];
export function WritingHistory({
  id,
  editor,
  restore,
  hasReport,
  pending,
}: {
  id: string;
  editor: ProjectEditorState;
  restore: (
    json: string,
    sources: string,
    plan?: Plan,
    refs?: LiveInput["sources"],
  ) => void;
  hasReport: boolean;
  pending: boolean;
}) {
  const ref = { projectId: editor.projectId, requestId: id } as const;
  const [issue, setIssue] = useState("");
  const [applied, setApplied] = useState("");
  const streaming = useRef(false);
  const queryKey = ["writing-history", editor.projectId, id] as const;
  const state = useQuery({
    queryKey,
    queryFn: () => manageWriting({ data: { ...ref, action: "read" } }),
    retry: false,
    refetchInterval: (query) => {
      const s = query.state.data;
      return (s?.ok &&
        (s.run.cancelled || s.run.result || s.run.phase === "paused")) ||
        query.state.dataUpdateCount > 60
        ? false
        : streaming.current
          ? 20000
          : 5000;
    },
  });
  const run = state.data?.ok ? state.data.run : null;
  streaming.current = useWritingEvents(
    editor.projectId,
    id,
    run?.events.length ?? 0,
    !!run && !run.result && !run.cancelled && run.phase !== "paused",
    state.refetch,
  );
  const submit = useMutation({
    mutationFn: (action: Action) => manageWriting({ data: { ...ref, action } }),
    retry: false,
    onSuccess: async (s) => {
      if (!s.ok) {
        setIssue(
          s.code === 412
            ? "تعارض نسخه‌ها. متن واردشده حفظ شد. نسخهٔ تازه را جداگانه بررسی کنید."
            : "نسخه در دسترس نیست.",
        );
        return;
      }
      setIssue("");
      await editor.queryClient.cancelQueries({ queryKey, exact: true });
      editor.queryClient.setQueryData<typeof s>(queryKey, (old) =>
        old?.ok && old.run.version > s.run.version ? old : s,
      );
    },
  });
  if (!run)
    return (
      <p role="status">
        {!pending && (state.isError || state.data?.ok === false)
          ? "وضعیت هنوز در دسترس نیست. از اجرای تکراری خودداری کنید."
          : "در حال دریافت وضعیت…"}
      </p>
    );
  const latest = run.history.at(-1),
    result = run.result;
  const edit = (change: Exclude<Action, string>["change"]) =>
    submit.mutate({ version: run.version, change });
  const safeApply = (draft: Article) => {
    if (
      editor.content &&
      editor.content !== applied &&
      !run.history.some(
        (h) =>
          toEditor(h.draft, run.plan, run.references) === editor.content ||
          toEditor(h.draft, run.plan, run.references, true) === editor.content,
      )
    ) {
      setIssue("ویرایشگر تغییر کرده است. برای حفظ متن، جایگزینی انجام نشد.");
      return;
    }
    const html = toEditor(draft, run.plan, run.references);
    editor.setContent(html);
    setApplied(html);
  };
  return (
    <div dir="rtl" className="space-y-2 bg-base-200/50 p-3 rounded-lg">
      <p role="status">
        {run.events
          .filter((e, i, list) => e.phase !== list[i - 1]?.phase)
          .map((e) => phaseNames[e.phase])
          .join(" ← ")}
      </p>
      {run.receipts.length > 0 && (
        <p>
          {run.receipts.length.toLocaleString("fa")} رسید مرحله‌ای
          {run.settlement === "settled" &&
            " · " + (run.charged ?? 0).toLocaleString("fa") + " اعتبار"}
        </p>
      )}
      {run.settlement === "review" && (
        <p role="alert">
          هزینهٔ اجرا نیاز به تطبیق دارد. پیش از اجرای دوباره، دفتر مصرف را
          بررسی کنید.
        </p>
      )}
      {!result && !run.cancelled && run.phase !== "paused" && (
        <button
          type="button"
          className="btn btn-sm"
          disabled={submit.isPending}
          onClick={() => submit.mutate("cancel")}
        >
          توقف پیش از مرحلهٔ بعد
        </button>
      )}
      {result && !hasReport && (
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => restore(result, run.sources, run.plan, run.references)}
        >
          بازیابی گزارش بدون اجرای دوباره
        </button>
      )}
      {(issue || submit.isError) && (
        <p role="alert">{issue || "ذخیره انجام نشد."}</p>
      )}
      {latest && run.version > 1 && (
        <p>
          متای نسخهٔ {run.version.toLocaleString("fa-IR")} · {latest.draft.meta}
        </p>
      )}
      {latest && result && (
        <details>
          <summary className="cursor-pointer">
            ویرایش بخش‌ها و بازیابی · نسخهٔ{" "}
            {run.version.toLocaleString("fa-IR")}
          </summary>
          <p>
            تغییرها نسخهٔ جدید می‌سازند. نقد پیشین به نسخهٔ جدید منتقل نمی‌شود.
          </p>
          {[
            ...latest.draft.blocks,
            { id: "meta", text: latest.draft.meta },
          ].map((b, i) => (
            <details key={b.id} className="my-2">
              <summary className="cursor-pointer">
                {b.id} · {b.text.split("\n")[0].slice(0, 55)}
              </summary>
              <form
                key={run.version}
                onSubmit={(ev) => {
                  ev.preventDefault();
                  const f = new FormData(ev.currentTarget);
                  const body = f.get("body");
                  edit({
                    block: b.id,
                    before: b.text,
                    after: typeof body === "string" ? body : b.text,
                    lock: f.has("locked"),
                  });
                }}
              >
                <textarea
                  name="body"
                  aria-label={"ویرایش " + b.id}
                  readOnly={latest.locked.includes(b.id)}
                  className="textarea w-full"
                  rows={7}
                  defaultValue={b.text}
                />
                <label>
                  <input
                    type="checkbox"
                    className="checkbox checkbox-sm"
                    name="locked"
                    defaultChecked={latest.locked.includes(b.id)}
                  />{" "}
                  قفل این بخش
                </label>
                <button className="btn btn-sm" disabled={submit.isPending}>
                  ثبت بخش
                </button>
              </form>
              {run.version > 1 &&
                (run.history[run.version - 2].draft.blocks[i]?.text ??
                  run.history[run.version - 2].draft.meta) !== b.text && (
                  <>
                    <p>نسخهٔ پیشین</p>
                    <del>
                      {run.history[run.version - 2].draft.blocks[i]?.text ??
                        run.history[run.version - 2].draft.meta}
                    </del>
                    <p>نسخهٔ فعلی</p>
                    <ins>{b.text}</ins>
                  </>
                )}
            </details>
          ))}
          {run.history.slice(0, -1).map((v, i) => (
            <button
              type="button"
              key={i}
              className="btn btn-sm"
              disabled={submit.isPending}
              onClick={() => edit({ restore: i + 1 })}
            >
              بازیابی نسخهٔ {i + 1} با حفظ قفل‌ها
            </button>
          ))}
          {run.version > 1 &&
            writingChecks(latest.draft, {
              keyword: run.keyword,
              brief: run.brief,
              plan: run.plan,
              sources:
                run.references ??
                run.sources.split("\n").map((row) => ({
                  url: row.split(" ")[0],
                  note: row.slice(row.indexOf(" ") + 1),
                })),
            }).map((f, i) => (
              <p key={i}>
                {f.block} · {f.reason}
              </p>
            ))}
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => safeApply(latest.draft)}
          >
            نمایش در ویرایشگر محلی
          </button>
          <a
            className="link mx-2"
            download="article.html"
            href={
              "data:text/html;charset=utf-8," +
              encodeURIComponent(
                draftHtml(latest.draft, run.plan, run.references),
              )
            }
          >
            دریافت HTML پیش‌نویس
          </a>
        </details>
      )}
    </div>
  );
}
