import { useEffect, useRef, useState } from "react";
import type { inspectArticleDraft } from "@/shared/articleDraft";
import {
  canEditArticleVisually,
  normalizeEditorHtml,
} from "./articleEditorHtml";

export function useArticleTextEditor({
  value,
  onChange,
  disabled = false,
  guidance,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  guidance?: {
    keyword: string;
    profile: string;
    brief: string;
    template: readonly string[];
    targetWords: number;
    maxWords?: number;
    structure: Pick<
      ReturnType<typeof inspectArticleDraft>,
      "wordCount" | "outline"
    >;
    links: readonly { url: string; title: string }[];
  };
}) {
  const [source, setSource] = useState(false);
  const [linkFeedback, setLinkFeedback] = useState("");
  const editor = useRef<HTMLDivElement>(null);
  const emitted = useRef<string | null>(null);
  const selectedText = useRef<Range | null>(null);
  const compatible = canEditArticleVisually(value);
  const visual = !source && compatible;

  useEffect(() => {
    // Do not reset the DOM on each keystroke: Persian composition and the caret must survive.
    if (
      visual &&
      editor.current &&
      (emitted.current !== value || editor.current.innerHTML === "")
    ) {
      editor.current.innerHTML = value;
      emitted.current = value;
      selectedText.current = null;
    }
  }, [value, visual]);

  function save() {
    if (!editor.current) return;
    emitted.current = normalizeEditorHtml(editor.current.innerHTML);
    onChange(emitted.current);
  }

  function addBlock(tag: "p" | "h2" | "h3" | "h4" | "h5" | "h6" | "ul") {
    if (!editor.current) return;
    const block = document.createElement(tag);
    const target =
      tag === "ul" ? block.appendChild(document.createElement("li")) : block;
    target.appendChild(document.createElement("br"));
    editor.current.appendChild(block);
    editor.current.focus();
    const range = document.createRange();
    range.selectNodeContents(target);
    range.collapse(true);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    save();
  }

  function focusHeading(heading: Element) {
    editor.current?.focus({ preventScroll: true });
    heading.scrollIntoView({ block: "nearest" });
    const range = document.createRange();
    range.selectNodeContents(heading);
    range.collapse(false);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  }

  function addOutline() {
    if (!editor.current || !guidance || editor.current.textContent?.trim())
      return;
    const headings = guidance.template.map((title) => {
      const heading = document.createElement("h2");
      heading.textContent = title;
      return heading;
    });
    editor.current.replaceChildren(
      ...headings.flatMap((heading) => {
        const paragraph = document.createElement("p");
        paragraph.appendChild(document.createElement("br"));
        return [heading, paragraph];
      }),
    );
    if (headings[0]?.nextElementSibling)
      focusHeading(headings[0].nextElementSibling);
    save();
  }

  function rememberSelection() {
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    if (!range || !editor.current?.contains(range.commonAncestorContainer))
      return;
    selectedText.current = range.collapsed ? null : range.cloneRange();
  }

  function insertInternalLink(destination: string) {
    const range = selectedText.current;
    if (
      !editor.current ||
      !range ||
      !editor.current.contains(range.commonAncestorContainer) ||
      !range.toString().trim()
    ) {
      setLinkFeedback("ابتدا یک عبارت را در متن مقاله انتخاب کنید.");
      return;
    }
    const start =
      range.startContainer instanceof Element
        ? range.startContainer
        : range.startContainer.parentElement;
    const end =
      range.endContainer instanceof Element
        ? range.endContainer
        : range.endContainer.parentElement;
    const paragraph = start?.closest("p,li,h2,h3,h4,h5,h6");
    if (
      !paragraph ||
      paragraph !== end?.closest("p,li,h2,h3,h4,h5,h6") ||
      start?.closest("a") ||
      end?.closest("a") ||
      range.cloneContents().querySelector("a")
    ) {
      setLinkFeedback(
        "عبارتی بدون لینک را از یک پاراگراف یا تیتر انتخاب کنید.",
      );
      return;
    }
    if (!URL.canParse(destination) || !/^https?:\/\//i.test(destination))
      return;
    const link = document.createElement("a");
    link.href = destination;
    link.appendChild(range.extractContents());
    range.insertNode(link);
    range.setStartAfter(link);
    range.collapse(true);
    selectedText.current = null;
    editor.current.focus({ preventScroll: true });
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    save();
    setLinkFeedback("لینک داخلی به متن اضافه شد.");
  }

  return {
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
  } as const;
}
