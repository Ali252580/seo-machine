import { ElementType, parseDocument } from "htmlparser2";
import { isArticleLinkTag } from "@/shared/articleLink";
import { isSupportedArticleHtml } from "@/shared/articleDraft";

const allowed = new Set([
  "h2",
  "nav",
  "h3",
  "h4",
  "h5",
  "h6",
  "aside",
  "p",
  "ul",
  "ol",
  "li",
  "strong",
  "em",
  "br",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
]);
type Node = ReturnType<typeof parseDocument>["children"][number];

export const canEditArticleVisually = isSupportedArticleHtml;

export function normalizeEditorHtml(html: string): string {
  function render(node: Node): string {
    if (node.type === ElementType.Text)
      return node.data
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    if (node.type !== ElementType.Tag) return "";
    if (
      node.name === "h2" &&
      /^section-[1-9]\d{0,2}$/.test(node.attribs.id ?? "")
    )
      return (
        '<h2 id="' +
        node.attribs.id +
        '">' +
        node.children.map(render).join("") +
        "</h2>"
      );
    if (node.name === "a") {
      const href = (node.attribs.href ?? "")
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;");
      const tag = `<a href="${href}">`;
      return isArticleLinkTag(tag)
        ? `${tag}${node.children.map(render).join("")}</a>`
        : node.children.map(render).join("");
    }
    if (node.name === "span") return node.children.map(render).join("");
    const name =
      ({ div: "p", b: "strong", i: "em" } as Record<string, string>)[
        node.name
      ] ?? node.name;
    if (!allowed.has(name)) return "";
    if (name === "br") return "<br>";
    return `<${name}>${node.children.map(render).join("")}</${name}>`;
  }
  return parseDocument(html).children.map(render).join("");
}
