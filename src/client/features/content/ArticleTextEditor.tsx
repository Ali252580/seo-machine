import { articleStyles } from "@/shared/articlePresentation";
import { ClipboardList, Link2 } from "lucide-react";

import { useArticleTextEditor } from "./useArticleTextEditor";
export function ArticleTextEditor(
  props: Parameters<typeof useArticleTextEditor>[0],
) {
  const {
    value,
    onChange,
    disabled,
    guidance,
    source,
    setSource,
    linkFeedback,
    editor,
    emitted,
    compatible,
    visual,
    save,
    addBlock,
    focusHeading,
    addOutline,
    rememberSelection,
    insertInternalLink,
  } = useArticleTextEditor(props);
  return (
    <section
      id="article-editor"
      className="min-w-0 scroll-mt-4 space-y-3"
      aria-label="ویرایش متن مقاله"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium">متن مقاله</h2>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={disabled || !compatible}
          aria-pressed={source}
          onClick={() => {
            emitted.current = null;
            setSource(!source);
          }}
        >
          {source ? "ویرایش دیداری" : "ویرایش HTML"}
        </button>
      </div>
      {guidance && (
        <aside
          aria-label="راهنمای نگارش"
          className="space-y-3 rounded-xl border border-primary/25 bg-base-200/50 p-3 text-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-semibold">
              <ClipboardList size={16} aria-hidden="true" /> راهنمای نگارش
            </h3>
            <span className="text-xs opacity-75">
              {guidance.structure.wordCount.toLocaleString("fa-IR")} واژه · هدف{" "}
              {guidance.targetWords.toLocaleString("fa-IR")}
              {guidance.maxWords &&
                " تا " + guidance.maxWords.toLocaleString("fa-IR")}
            </span>
          </div>
          {guidance.structure.wordCount > 0 &&
            (guidance.structure.wordCount < guidance.targetWords ||
              (guidance.maxWords !== undefined &&
                guidance.structure.wordCount > guidance.maxWords)) && (
              <a
                className="link link-primary"
                href="#article-review"
                role="status"
              >
                تعداد واژه خارج از بازه است · بررسی و اصلاح بخش
              </a>
            )}
          <p className="leading-6">
            <span className="font-medium">{guidance.profile}</span>
            {guidance.keyword.trim() && (
              <>
                {" "}
                · عبارت هدف <bdi>{guidance.keyword.trim()}</bdi>
              </>
            )}
          </p>
          {guidance.brief.trim() && (
            <p className="break-words text-xs leading-6 opacity-80">
              {guidance.brief.trim()}
            </p>
          )}
          <details className="rounded-lg border border-base-300 bg-base-100 px-3">
            <summary className="cursor-pointer py-2 font-medium">
              {guidance.structure.outline.length
                ? "ساختار متن"
                : "ساختار پیشنهادی"}
            </summary>
            {guidance.structure.outline.length > 0 ? (
              <ol className="space-y-1 pb-2">
                {guidance.structure.outline.map(({ title, level }, index) => (
                  <li
                    key={index}
                    style={{ paddingInlineStart: (level - 2) * 0.75 + "rem" }}
                  >
                    <bdi className="me-2 text-xs opacity-70">H{level}</bdi>
                    {visual && !disabled ? (
                      <button
                        type="button"
                        className="link link-hover text-start"
                        onClick={() => {
                          const headings = [
                            ...(editor.current?.querySelectorAll(
                              "h2,h3,h4,h5,h6",
                            ) ?? []),
                          ].filter((heading) => heading.textContent?.trim());
                          if (headings[index]) focusHeading(headings[index]);
                        }}
                      >
                        {title}
                      </button>
                    ) : (
                      title
                    )}
                  </li>
                ))}
              </ol>
            ) : (
              <div className="space-y-2 pb-3">
                <ol className="list-inside list-decimal space-y-1">
                  {guidance.template.map((title) => (
                    <li key={title}>{title}</li>
                  ))}
                </ol>
                {visual && !disabled && !guidance.structure.wordCount && (
                  <button
                    type="button"
                    className="btn btn-outline btn-xs"
                    onClick={addOutline}
                  >
                    افزودن تیترها به متن
                  </button>
                )}
              </div>
            )}
          </details>
          {visual && !disabled && guidance.links.length > 0 && (
            <details className="rounded-lg border border-base-300 bg-base-100 px-3">
              <summary className="cursor-pointer py-2 font-medium">
                لینک‌های داخلی پیشنهادی
              </summary>
              <p className="mb-2 text-xs leading-6 opacity-75">
                یک عبارت توصیفی در متن انتخاب کنید و سپس مقصد را بزنید.
              </p>
              <ul className="space-y-1 pb-2">
                {guidance.links.map(({ url, title }) => (
                  <li key={url}>
                    <button
                      type="button"
                      className="link link-hover inline-flex items-center gap-2 text-start"
                      onPointerDown={rememberSelection}
                      onClick={() => insertInternalLink(url)}
                    >
                      <Link2
                        size={14}
                        className="shrink-0"
                        aria-hidden="true"
                      />{" "}
                      {title}
                    </button>
                  </li>
                ))}
              </ul>
              {linkFeedback && (
                <p role="status" className="pb-2 text-xs leading-6">
                  {linkFeedback}
                </p>
              )}
            </details>
          )}
        </aside>
      )}
      {!compatible && (
        <p className="text-sm text-warning" role="status">
          متن دارای قالب‌بندی خارج از ویرایشگر ساده است؛ برای حفظ کامل محتوا،
          حالت HTML نمایش داده می‌شود.
        </p>
      )}
      {visual ? (
        <>
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="افزودن بخش به انتهای مقاله"
          >
            {(
              [
                ["p", "پاراگراف"],
                ["h2", "بخش H2"],
                ["h3", "زیرتیتر H3"],
                ["h4", "H4"],
                ["h5", "H5"],
                ["h6", "H6"],
                ["ul", "فهرست"],
              ] as const
            ).map(([tag, label]) => (
              <button
                key={tag}
                type="button"
                className="btn btn-outline btn-sm"
                disabled={disabled}
                onClick={() => addBlock(tag)}
              >
                + {label}
              </button>
            ))}
          </div>
          <p
            id="article-edit-help"
            className="text-xs leading-6 text-base-content/60"
          >
            متن را مستقیم ویرایش کنید. متن جای‌گذاری‌شده بدون قالب‌بندی وارد
            می‌شود.
          </p>
          <style>{articleStyles}</style>
          <div
            ref={editor}
            role="textbox"
            aria-label="متن مقاله"
            aria-multiline="true"
            aria-describedby="article-edit-help"
            aria-disabled={disabled}
            contentEditable={!disabled}
            suppressContentEditableWarning
            dir="rtl"
            className="seo-article overflow-x-auto [&_table]:w-full [&_table]:my-5 [&_table]:text-sm [&_th]:bg-base-200 [&_th]:text-start [&_td]:border [&_td]:border-base-300 [&_td]:p-2 [&_th]:p-2 min-h-96 rounded-lg border border-base-300 p-4 leading-8 break-words focus-visible:outline-2 focus-visible:outline-primary [&_h2]:my-4 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:my-3 [&_h3]:text-lg [&_h3]:font-semibold [&_p]:my-3 [&_ul]:list-inside [&_ul]:list-disc [&_ol]:list-inside [&_ol]:list-decimal"
            onInput={save}
            onSelect={rememberSelection}
            onPointerUp={rememberSelection}
            onKeyUp={rememberSelection}
            onDrop={(event) => event.preventDefault()}
            onPaste={(event) => {
              event.preventDefault();
              if (disabled) return;
              const selection = window.getSelection();
              if (
                !selection?.rangeCount ||
                !editor.current?.contains(selection.anchorNode) ||
                !editor.current.contains(selection.focusNode)
              )
                return;
              const range = selection.getRangeAt(0);
              range.deleteContents();
              const fragment = document.createDocumentFragment();
              event.clipboardData
                .getData("text/plain")
                .split(/\r?\n/)
                .forEach((line, index) => {
                  if (index) fragment.appendChild(document.createElement("br"));
                  fragment.appendChild(document.createTextNode(line));
                });
              const last = fragment.lastChild!;
              range.insertNode(fragment);
              range.setStartAfter(last);
              range.collapse(true);
              selection.removeAllRanges();
              selection.addRange(range);
              save();
            }}
          />
        </>
      ) : (
        <textarea
          aria-label="متن مقاله به صورت HTML"
          className="textarea textarea-bordered min-h-96 w-full font-mono text-sm"
          dir="rtl"
          disabled={disabled}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </section>
  );
}
