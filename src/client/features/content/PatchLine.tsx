import type { Plan } from "@/shared/editorial";
import type { Article } from "@/shared/liveWriting";
import { liveCap } from "@/shared/liveWriting";
import {
  applyBillingMarkupUsd,
  AUTUMN_SEO_DATA_CREDITS_PER_USD,
} from "@/shared/billing";
export function PatchLine({
  report,
  plan,
  ready,
  pending,
  request,
  line,
  selectLine,
  revisionNote,
  note,
}: {
  report: { draft: Article };
  plan: Plan;
  ready: boolean;
  pending: boolean;
  request: () => void;
  line: string;
  selectLine: (v: string) => void;
  revisionNote: string;
  note: (v: string) => void;
}) {
  const block = line.split(".")[0];
  return (
    <details>
      <summary className="cursor-pointer">
        اصلاح پیشنهادی نویسنده و نقد دوباره
      </summary>
      <p>
        یک نوبت برای نسخهٔ اولیه و بدون تغییر بخش قفل‌شده. حداکثر{" "}
        {Math.ceil(
          applyBillingMarkupUsd(liveCap) * AUTUMN_SEO_DATA_CREDITS_PER_USD,
        )}{" "}
        اعتبار. متن فعلی ویرایشگر جایگزین نمی‌شود.
      </p>
      <label>
        سطر موردنظر
        <select
          value={line}
          className="select w-full"
          onChange={(ev) => selectLine(ev.target.value)}
        >
          {report.draft.blocks.flatMap((b) =>
            b.text.split("\n").map(
              (text, j) =>
                text.trim() && (
                  <option
                    key={b.id + "." + j}
                    value={b.id + "." + j}
                    disabled={plan.outline.find((o) => o.id === b.id)?.locked}
                  >
                    {b.id} · {text.slice(0, 55)}
                  </option>
                ),
            ),
          )}
        </select>
      </label>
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
          !!plan.outline.find((o) => o.id === block)?.locked ||
          revisionNote.trim().length < 12 ||
          pending
        }
        onClick={() => request()}
      >
        {pending ? "در حال اصلاح…" : "اصلاح و نقد همین نسخه"}
      </button>
    </details>
  );
}
