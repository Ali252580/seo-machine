import {
  type SlowSummary,
  speedTitle,
  caveat,
  rowLabel,
} from "@/shared/speed/summary";
export const escapeText = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
export function summaryHtml(s: SlowSummary) {
  return (
    '<div dir="rtl"><h2>' +
    speedTitle +
    " · " +
    escapeText(s.asOf) +
    '</h2><p class="lead">' +
    escapeText(s.headline) +
    "</p><p>" +
    escapeText(s.quality) +
    "</p><p>" +
    escapeText(s.weekly) +
    "</p>" +
    s.readings.map((line) => "<p>" + escapeText(line) + "</p>").join("") +
    "<p>" +
    caveat +
    "</p>" +
    s.rows
      .map(
        (r) =>
          '<article style="border-bottom:1px solid #cedbd9;padding:12px 0;break-inside:avoid"><strong>' +
          escapeText(rowLabel(r)) +
          "</strong><p>" +
          escapeText(r.detail) +
          '</p><bdi dir="ltr">' +
          escapeText(r.url) +
          "</bdi></article>",
      )
      .join("") +
    "</div>"
  );
}
