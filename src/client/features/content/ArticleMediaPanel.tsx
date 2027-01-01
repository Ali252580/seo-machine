import { PhotoEditor } from "./PhotoEditor";
import {
  mediaSlots,
  photoBrief,
  coverKey,
  type ArticleImage,
  type SectionImages,
} from "./articleMedia";
import { useState, type Dispatch, type SetStateAction } from "react";

import {
  buildElementorTemplate,
  readElementorTemplate,
} from "./elementorTemplate";

export function ArticleMediaPanel({
  projectId,
  title,
  keyword,
  slug,
  kind,
  content,
  image: cover,
  onImage: onCover,
  sections,
  setSections,
  onImport,
  canUpload,
}: {
  projectId: string;
  title: string;
  keyword: string;
  slug: string;
  kind: "page" | "post";
  content: string;
  sections: SectionImages;
  setSections: Dispatch<SetStateAction<SectionImages>>;
  image: ArticleImage | null;
  onImage: (image: ArticleImage | null) => void;
  onImport: (article: ReturnType<typeof readElementorTemplate>) => void;
  canUpload: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(coverKey);
  const [exportError, setExportError] = useState("");
  const slots = mediaSlots(content);
  const slot = slots.find((s) => s.key === selected) ?? slots[0];
  const placed = slot.key === coverKey ? cover : (sections[slot.key] ?? null);
  const unplaced = Object.keys(sections).filter(
    (k) => !slots.some((s) => s.key === k),
  );
  function onImage(next: ArticleImage | null) {
    if (slot.key === coverKey) return onCover(next);
    setSections((prev) => {
      const copy = { ...prev };
      if (next) copy[slot.key] = next;
      else delete copy[slot.key];
      return copy;
    });
  }
  function exportTemplate() {
    try {
      const template = buildElementorTemplate({
        title,
        kind,
        content,
        image: cover?.url ? cover : undefined,
        sections,
      });
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(template, null, 2)], {
          type: "application/json",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `${slug || "openseo-article"}-elementor.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1_000);
      setExportError("");
    } catch {
      setExportError(
        "برای خروجی Elementor، عنوان و متن مقاله را کامل کنید و فقط از HTML سادهٔ مجاز استفاده کنید.",
      );
    }
  }

  async function importTemplate(file: File | undefined) {
    if (!file) return;
    try {
      if (file.size > 100_000) throw new Error("Template too large");
      onImport(readElementorTemplate(await file.text()));
      setExportError("");
    } catch {
      setExportError(
        "این قالب با ساختار سادهٔ خروجی SEO Machine سازگار نیست. هیچ محتوایی تغییر نکرد.",
      );
    }
  }

  return (
    <section className="min-w-0 space-y-3 rounded-xl border border-base-300 p-4">
      <h2 className="font-medium">تصاویر مقاله</h2>
      <label className="grid min-w-0 gap-1 text-sm">
        جای تصویر
        <select
          disabled={busy}
          className="select select-bordered w-full min-w-0 truncate"
          value={slot.key}
          onChange={(e) => setSelected(e.target.value)}
        >
          {slots.map((s) => (
            <option key={s.key} value={s.key}>
              {(s.key === coverKey ? cover : sections[s.key]) ? "✓ " : ""}
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs leading-6 text-base-content/70">
        برای نمونه‌کار از عکس واقعی پروژه استفاده کنید. هر بار ساخت تصویر اعتبار
        مصرف می‌کند.
      </p>
      {placed && (
        <div className="space-y-2 py-2 text-sm">
          {(
            [
              ["alt", "متن جایگزین"],
              ["caption", "زیرنویس"],
              ["description", "توضیح مرتبط با این بخش"],
            ] as const
          ).map(([field, label]) => (
            <label key={field} className="grid gap-1">
              {label}
              <input
                className="input w-full"
                maxLength={field === "description" ? 500 : 250}
                dir="auto"
                value={placed[field] ?? ""}
                onChange={(ev) =>
                  onImage({
                    ...placed,
                    caption: placed.caption ?? "",
                    [field]: ev.target.value,
                  })
                }
              />
            </label>
          ))}
        </div>
      )}
      <PhotoEditor
        onBusy={setBusy}
        key={slot.key}
        projectId={projectId}
        brief={photoBrief(slot, title, keyword)}
        canUpload={canUpload}
        image={placed}
        onImage={onImage}
        filename={slug + "-" + slots.indexOf(slot)}
      />
      {unplaced.length > 0 && (
        <details className="text-sm">
          <summary>عکس‌های بدون بخش پس از تغییر تیترها</summary>
          {unplaced.map((key) => (
            <p key={key}>
              <a className="link" download href={sections[key].preview}>
                دریافت {sections[key].alt || "تصویر"}
              </a>
            </p>
          ))}
        </details>
      )}
      <p className="text-xs leading-6 text-base-content/70">
        فقط عکس‌های تأییدشده و بارگذاری‌شده در همین وردپرس وارد پیش‌نویس جدید و
        المنتور می‌شوند. عکس‌های محلی را پیش از خروج دانلود کنید.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-secondary h-auto min-h-10 max-w-full whitespace-normal py-2"
          disabled={!content.trim() || !title.trim()}
          onClick={exportTemplate}
        >
          دریافت JSON قابل ویرایش در Elementor
        </button>
        <label className="btn btn-outline">
          واردکردن JSON همین مقاله
          <input
            type="file"
            disabled={busy}
            accept=".json,application/json"
            className="sr-only"
            onChange={(event) => {
              void importTemplate(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>
      </div>

      {exportError && (
        <p role="alert" className="text-error text-sm">
          {exportError}
        </p>
      )}
    </section>
  );
}
