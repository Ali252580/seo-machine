import { downloadFile } from "@/client/lib/download";
import {
  presetDraft,
  presetWorksheet,
  reportPresets,
  type TemplateDraft,
} from "./reportPresets";

export function ReportPresetGallery({
  onChoose,
  remaining,
}: {
  onChoose: (draft: TemplateDraft) => void;
  remaining?: number;
}) {
  return (
    <section aria-labelledby="preset-title" className="space-y-3">
      <h2 id="preset-title" className="text-lg font-semibold">
        قالب‌های آمادهٔ سئو
      </h2>
      <p className="text-sm leading-7 text-base-content/75">
        برای استفاده با دستیار، یک نسخه در پروژه ذخیره کنید. از منوی قالب
        ذخیره‌شده می‌توانید دستور نگارش را برای گفت‌وگو کپی کنید. برای تکمیل
        دستی یا چاپ، کاربرگ را دانلود کنید.
      </p>
      {remaining === 0 && (
        <p role="status" className="text-sm">
          ظرفیت قالب‌های پروژه پر است. می‌توانید کاربرگ را دانلود کنید یا یک
          قالب ذخیره‌شده را ویرایش کنید.
        </p>
      )}
      <div className="grid gap-3 md:grid-cols-3">
        {reportPresets.map((p) => (
          <article
            key={p.id}
            className="flex min-w-0 flex-col gap-3 rounded-box border border-base-300 p-4"
          >
            <h3 className="font-semibold">{p.name}</h3>
            <p className="text-sm leading-7">{p.description}</p>
            <p className="text-xs leading-6 text-base-content/75">
              <strong>دادهٔ موردنیاز</strong>
              <br />
              {p.data}
            </p>
            <details className="rounded-lg bg-base-200 p-2 text-sm">
              <summary className="cursor-pointer">بخش‌های گزارش و مرجع</summary>
              <ol className="my-2 list-inside list-decimal space-y-1">
                {p.sections.map((s) => (
                  <li key={s.title}>{s.title}</li>
                ))}
              </ol>
              <a
                className="link"
                href={p.source.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {p.source.name}
              </a>
            </details>
            <div className="mt-auto grid gap-2">
              <button
                type="button"
                className="btn btn-primary btn-sm min-h-10"
                disabled={remaining === 0}
                onClick={() => onChoose(presetDraft(p))}
              >
                تنظیم و ذخیره در پروژه
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm min-h-10"
                onClick={() =>
                  downloadFile(
                    presetWorksheet(p),
                    `openseo-${p.id}.html`,
                    "text/html",
                  )
                }
              >
                دانلود کاربرگ قابل چاپ
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
