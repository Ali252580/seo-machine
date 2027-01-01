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
        بخش یا سطر موردنظر
        <select
          value={line}
          className="select w-full"
          onChange={(ev) => selectLine(ev.target.value)}
        >
          {report.draft.blocks.map((b) => (
            <option
              key={b.id}
              value={b.id + ".all"}
              disabled={plan.outline.find((o) => o.id === b.id)?.locked}
            >
              تمام بخش · {b.text.split("\n")[0].slice(0, 52)}
            </option>
          ))}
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
      <label>
        نوع اصلاح
        <select
          className="select w-full"
          value=""
          onChange={(ev) => note(ev.target.value)}
        >
          <option value="" disabled>
            انتخاب دستور ویرایش
          </option>
          {[
            "این قسمت را روان بازنویسی کن.",
            "با جزئیات مستند، این قسمت را گسترش بده.",
            "تکرارها را حذف و متن را کوتاه کن.",
            "متن را برای مخاطب عمومی ساده کن.",
            "نثر فارسی و نیم‌فاصله‌ها را بهبود بده.",
            "فقط املا و دستور زبان را اصلاح کن.",
            "لحن را با لحن برند هماهنگ کن.",
            "این تیتر را روشن و طبیعی کن.",
            "یک مثال کاربردی مستند اضافه کن.",
            "متن را با منبع ارجاع‌شده تطبیق بده.",
          ].map((s) => (
            <option key={s}>{s}</option>
          ))}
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
