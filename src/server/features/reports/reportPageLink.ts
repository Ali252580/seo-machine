import { shortPageLabel } from "@/shared/pageNames";
function escape(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
export function reportPageLink(value: string) {
  try {
    const url = new URL(value);
    if (
      (url.protocol === "https:" || url.protocol === "http:") &&
      !url.username &&
      !url.password
    ) {
      const href = escape(url.href);
      const label =
        url.pathname === "/" && !url.search
          ? "صفحهٔ اصلی"
          : shortPageLabel(value);
      return (
        '<a href="' +
        href +
        '" title="' +
        href +
        '" target="_blank" rel="noopener noreferrer">' +
        escape(label) +
        "</a>"
      );
    }
  } catch {
    /* Query labels and other non-URLs stay plain text. */
  }
  return escape(value);
}
