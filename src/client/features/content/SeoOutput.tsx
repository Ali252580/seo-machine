import { useState } from "react";
import { makeSeo, standalone, markdown } from "@/shared/articleSeo";
import { languageOf } from "@/shared/articleOptions";
import { restore } from "./ReportDetails";
import type { ProjectEditorState } from "./useProjectEditor";
import { z } from "zod";

const schema = z.object({
  meta: z.string(),
  description: z.string(),
  related: z.string(),
});
function read(key: string) {
  try {
    return schema.parse(JSON.parse(localStorage.getItem(key) ?? "null"));
  } catch {
    return { meta: "", description: "", related: "" };
  }
}
export function SeoOutput({ e }: { e: ProjectEditorState }) {
  const store = e.storageKey + ":seo-fields";
  const [fields, change] = useState(() => read(store));
  const [approved, setApproved] = useState("");
  const [error, setError] = useState("");
  if (!e.content) return null;
  const saved = restore(e.storageKey + ":review-v2");
  const same = saved?.html === e.content;
  const verified = saved?.references ?? [];
  const first = e.draftStructure.text.split(/[.!؟]/)[0].slice(0, 155);
  const desc = same ? saved.answer.result.draft.meta : first;
  const keywords =
    fields.related ||
    saved?.plan?.demand
      .filter((q) => q !== e.keyword)
      .slice(0, 6)
      .join("، ") ||
    "";
  const input = {
    html: e.content,
    title: e.title,
    keyword: e.keyword,
    slug: e.draftSlug,
    lang: languageOf({
      settings: e.settings,
      locale: e.project?.languageCode ?? "fa",
    }),
    description: fields.description.trim() || desc,
    metaTitle: fields.meta,
    related: keywords.split(/[،,\n]/).map((s) => s.trim()),
    domain: e.project?.domain ?? "",
    page: e.targetPage,
    internal: e.research?.internalLinks ?? saved?.plan?.links ?? [],
    sources: verified,
    featured: e.settings.images === "off" ? null : e.image,
    media: e.settings.images === "off" ? [] : Object.values(e.sections),
    schemaFaq: approved === e.content,
  };
  const info = makeSeo(input);
  const field = (
    id: keyof typeof fields,
    label: string,
    fallback: string,
    maxLength: number,
  ) => (
    <label className="grid gap-1">
      {label}
      <input
        className="input w-full"
        dir="auto"
        maxLength={maxLength}
        placeholder={fallback}
        value={fields[id]}
        onChange={(ev) => {
          const next = { ...fields, [id]: ev.target.value };
          change(next);
          try {
            localStorage.setItem(store, JSON.stringify(next));
            setError("");
          } catch {
            setError("این تغییر در مرورگر ذخیره نشد.");
          }
        }}
      />
    </label>
  );
  function download(type: "html" | "json" | "md") {
    const text =
      type === "html"
        ? standalone(input)
        : type === "md"
          ? markdown(e.content, e.title)
          : JSON.stringify(info, null, 2);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([text], {
        type: type === "json" ? "application/json" : "text/plain;charset=utf-8",
      }),
    );
    a.download = (e.draftSlug || "draft") + "." + type;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <details className="my-3 min-w-0 rounded-xl border border-base-300 bg-base-100 p-4 text-sm">
      <summary className="cursor-pointer font-semibold">
        خروجی سئو و اشتراک‌گذاری ·{" "}
        {info.issues.length
          ? info.issues.length.toLocaleString("fa-IR") + " مورد نیازمند بررسی"
          : "پیش‌نمایش"}
      </summary>
      <div className="mt-4 grid min-w-0 gap-3">
        {field("meta", "عنوان جست‌وجو", e.title, 80)}
        {field("description", "توضیح جست‌وجو", desc, 165)}
        {field("related", "عبارت‌های مرتبط", keywords, 480)}
        <label className="grid gap-1">
          نامک
          <input
            dir="auto"
            className="input w-full"
            value={e.slug}
            disabled={!!e.targetPage}
            placeholder={e.draftSlug}
            maxLength={180}
            onChange={(ev) => e.setSlug(ev.target.value)}
          />
        </label>
        <div
          className="space-y-1 break-words rounded-lg border border-base-300 p-3"
          dir="auto"
        >
          <bdi className="text-xs">{input.domain}</bdi>
          <p className="font-semibold text-primary">{info.title}</p>
          <p className="leading-6">{info.description}</p>
        </div>
        {info.issues.map((i, k) => (
          <p key={k}>
            <strong>{i.section}</strong> · {i.reason} {i.fix}
          </p>
        ))}
        <details>
          <summary className="cursor-pointer">
            لینک‌های داخلی و منابع خوانده‌شده
          </summary>
          {[...info.internal, ...info.sources].map((l) => (
            <p className="break-words" key={l.url}>
              <a href={l.url} className="link" target="_blank" rel="noreferrer">
                {l.title || new URL(l.url).hostname}
              </a>
            </p>
          ))}
        </details>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            className="checkbox checkbox-sm"
            checked={approved === e.content}
            onChange={(ev) => setApproved(ev.target.checked ? e.content : "")}
          />
          پرسش‌های صفحه را بررسی کرده‌ام و برای خروجی Schema.org تأیید می‌کنم.
          این گزینه نمایش ویژه در گوگل ایجاد نمی‌کند.
        </label>
        <details className="min-w-0">
          <summary className="cursor-pointer">Open Graph و JSON-LD</summary>
          <pre className="max-h-80 max-w-full overflow-auto text-xs" dir="ltr">
            {JSON.stringify(info, null, 2)}
          </pre>
        </details>
        {error && <p role="alert">{error}</p>}
        <div className="flex flex-wrap gap-2">
          {(["json", "html", "md"] as const).map((t) => (
            <button
              className="btn btn-sm btn-outline"
              key={t}
              type="button"
              disabled={
                t !== "json" &&
                (!e.title.trim() || !e.draftStructure.supportedHtml)
              }
              onClick={() => download(t)}
            >
              دریافت{" "}
              {t === "json" ? "اطلاعات سئو" : t === "md" ? "Markdown" : "HTML"}
            </button>
          ))}
        </div>
      </div>
    </details>
  );
}
