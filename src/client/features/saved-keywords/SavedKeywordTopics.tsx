import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { ChevronDown, Layers, Table2 } from "lucide-react";
import { toast } from "sonner";
import type { SavedKeywordRow } from "@/types/keywords";
import type { RowSelectionState } from "@tanstack/react-table";
import { SavedSignals, SavedIntent } from "./SavedSignals";
import { keywordTopics } from "./keywordTopics";

const count = (n: number) => n.toLocaleString("fa-IR");
export function KeywordViewSwitch({
  grouped,
  change,
}: {
  grouped: boolean;
  change: (value: boolean) => void;
}) {
  return (
    <div
      role="group"
      aria-label="نمای کلمات"
      className="inline-flex max-w-full gap-1 rounded-xl bg-base-200 p-1"
    >
      {[
        { title: "موضوعی", value: true, icon: Layers },
        { title: "جدول", value: false, icon: Table2 },
      ].map(({ title, value, icon: Icon }) => (
        <button
          key={title}
          type="button"
          className={`btn btn-sm min-h-11 gap-2 rounded-lg px-4 ${value === grouped ? "btn-primary" : "btn-ghost"}`}
          aria-pressed={value === grouped}
          onClick={() => change(value)}
        >
          <Icon aria-hidden="true" size={16} />
          {title}
        </button>
      ))}
    </div>
  );
}

type Props = {
  rows: SavedKeywordRow[];
  selection: RowSelectionState;
  setSelection: Dispatch<SetStateAction<RowSelectionState>>;
  busy: boolean;
};
export function SavedKeywordTopics({
  rows,
  selection,
  setSelection,
  busy,
}: Props) {
  const topics = useMemo(() => keywordTopics(rows), [rows]);
  const multiMarket = new Set(topics.map((t) => t.market)).size > 1;
  function toggle(items: SavedKeywordRow[]) {
    const next = { ...selection };
    const clear = items.every((item) => selection[item.id]);
    for (const item of items) {
      if (clear) delete next[item.id];
      else next[item.id] = true;
    }
    if (Object.values(next).filter(Boolean).length > 2000) {
      toast.error("در هر مرحله حداکثر ۲۰۰۰ عبارت انتخاب کنید.");
      return;
    }
    setSelection(next);
  }
  return (
    <div className="space-y-3">
      <p className="text-xs leading-6 text-base-content/70">
        گروه‌بندی بر اساس واژه‌های مشترک است. برای انتخاب چند عبارت، روی آن‌ها
        بزنید.
      </p>
      {topics.map((topic, i) => (
        <Topic
          key={topic.id}
          topic={topic}
          initialOpen={i < 4}
          multiMarket={multiMarket}
          selection={selection}
          toggle={toggle}
          busy={busy}
        />
      ))}
    </div>
  );
}

function Topic({
  topic,
  selection,
  multiMarket,
  initialOpen,
  toggle,
  busy,
}: {
  topic: ReturnType<typeof keywordTopics<SavedKeywordRow>>[number];
  selection: RowSelectionState;
  multiMarket: boolean;
  initialOpen: boolean;
  toggle: (rows: SavedKeywordRow[]) => void;
  busy: boolean;
}) {
  const [open, setOpen] = useState(initialOpen);
  const selected = topic.rows.filter((r) => selection[r.id]).length;
  const all = selected === topic.rows.length;
  return (
    <section
      className="min-w-0 overflow-hidden rounded-xl border border-base-300"
      aria-label={topic.title}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-1 bg-base-200/50 px-3 py-1">
        <button
          type="button"
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-start"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <ChevronDown
            size={16}
            aria-hidden="true"
            className={open ? "shrink-0" : "shrink-0 rotate-90"}
          />
          <span className="min-w-0 text-sm font-bold [overflow-wrap:anywhere]">
            {topic.title}
            {multiMarket && (
              <bdi className="ms-2 text-xs font-normal">{topic.market}</bdi>
            )}
          </span>
          <span className="badge badge-sm badge-ghost shrink-0">
            {count(topic.rows.length)}
          </span>
        </button>
        {selected > 0 && (
          <span className="text-xs text-primary">{count(selected)} انتخاب</span>
        )}
        <button
          type="button"
          className="btn btn-ghost btn-sm min-h-11 px-2 text-xs text-primary"
          disabled={busy}
          onClick={() => toggle(topic.rows)}
        >
          {all ? "لغو انتخاب" : "انتخاب همه"}
        </button>
      </div>
      {open && (
        <div className="divide-y divide-base-300 px-3">
          {topic.parts.map((part) => {
            const checked = part.rows.every((r) => selection[r.id]);
            return (
              <div className="py-3" key={part.label}>
                {part.label && (
                  <div className="flex flex-wrap items-center justify-between gap-x-2">
                    <h3 className="text-sm font-semibold">
                      {part.label}{" "}
                      <span className="text-xs font-normal text-base-content/60">
                        ({count(part.rows.length)})
                      </span>
                    </h3>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs min-h-11 text-primary"
                      disabled={busy}
                      onClick={() => toggle(part.rows)}
                    >
                      {checked ? "لغو انتخاب دسته" : "انتخاب دسته"}
                    </button>
                  </div>
                )}
                <div className="grid gap-1">
                  {part.rows.map((row) => (
                    <div
                      key={row.id}
                      className={`flex min-h-11 max-w-full flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm leading-6 focus-within:ring-2 focus-within:ring-primary ${selection[row.id] ? "border-primary bg-primary/10" : "border-base-300 hover:border-primary/50"}`}
                    >
                      <label className="flex min-w-0 flex-1 basis-36 cursor-pointer items-center gap-2">
                        {" "}
                        <input
                          type="checkbox"
                          className="checkbox checkbox-primary checkbox-xs shrink-0"
                          checked={!!selection[row.id]}
                          disabled={busy}
                          onChange={() => toggle([row])}
                        />
                        <bdi className="min-w-0 [overflow-wrap:anywhere]">
                          {row.keyword}
                        </bdi>
                      </label>
                      <SavedIntent row={row} />
                      <div className="basis-full ps-6 [&:has(>div:empty)]:hidden">
                        <SavedSignals row={row} compact />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
