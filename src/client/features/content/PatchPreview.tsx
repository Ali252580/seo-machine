import { WritingVerdict } from "./WritingVerdict";
import type { Saved } from "./ReportDetails";
import type { ProjectEditorState } from "./useProjectEditor";
export function PatchPreview({
  suggestion,
  e,
  save,
  setNotice,
  setSuggestion,
  storage: key,
}: {
  suggestion: { before: Saved; after: Saved; base: string };
  e: ProjectEditorState;
  save: (value: Saved) => void;
  setNotice: (s: string) => void;
  setSuggestion: (v: undefined) => void;
  storage: string;
}) {
  return (
    <>
      {" "}
      {suggestion && (
        <div className="space-y-3 rounded-lg border border-base-300 p-3">
          <h3 className="font-bold">پیش‌نمایش اصلاح پیشنهادی</h3>
          {suggestion.after.answer.result.draft.blocks.map((b, i) => {
            const old = suggestion.before.answer.result.draft.blocks[i];
            if (old?.text === b.text) return null;
            return (
              <div key={b.id}>
                <del className="block whitespace-pre-wrap">{old?.text}</del>
                <ins className="block whitespace-pre-wrap text-success">
                  {b.text}
                </ins>
              </div>
            );
          })}
          <WritingVerdict
            saved={suggestion.after}
            content={suggestion.after.html}
          />
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={
              suggestion.base !== e.content ||
              (e.content !== "" && e.content !== suggestion.before.html) ||
              suggestion.after.answer.result.verdict === "block"
            }
            onClick={() => {
              try {
                localStorage.setItem(
                  key + ":beforePatch",
                  JSON.stringify(suggestion.before),
                );
                localStorage.setItem(key, JSON.stringify(suggestion.after));
                save(suggestion.after);
                e.setContent(suggestion.after.html);
                setSuggestion(undefined);
              } catch {
                setNotice("نسخه ذخیره نشد. متن فعلی تغییر نکرد.");
              }
            }}
          >
            پذیرش اصلاح
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setSuggestion(undefined);
              setNotice("متن قبلی حفظ شد.");
            }}
          >
            رد پیشنهاد
          </button>
        </div>
      )}
    </>
  );
}
