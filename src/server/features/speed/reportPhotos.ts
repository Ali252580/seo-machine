import { sort } from "remeda";
import { REPORT_MAX_HTML_BYTES } from "@/types/schemas/reports";
import { photoUrl } from "@/shared/speed/photo";
import type { SlowSummary } from "@/shared/speed/summary";
import { publicPage } from "./evidence";
import { escapeText } from "./summaryHtml";

export function photoLink(url: string, index: number) {
  return (
    '<a class="repair-photo pic-' +
    index +
    '" href="' +
    escapeText(url).replaceAll('"', "&quot;") +
    '" target="_blank" rel="noopener noreferrer">باز کردن تصویر ↗</a>'
  );
}
export function photoSources(plans: SlowSummary["plans"]) {
  return [
    ...new Set(
      (plans ?? []).flatMap(({ lab }) =>
        lab.findings.flatMap((f) => {
          const url = photoUrl(lab.url, f);
          return url ? [url] : [];
        }),
      ),
    ),
  ];
}
async function imageData(url: string) {
  const { nodePageFetch } = await import("@/server/lib/audit/node-fetch");
  const res = await nodePageFetch(url, { timeoutMs: 4000, attempt: 0 });
  if (!res.ok) return null;
  const type = res.headers.get("content-type")?.split(";")[0].toLowerCase();
  const data = Buffer.from(await res.arrayBuffer());
  if (data.length > 320000 || data.length < 12) return null;
  const matches =
    (type === "image/webp" &&
      data.toString("ascii", 0, 4) === "RIFF" &&
      data.toString("ascii", 8, 12) === "WEBP") ||
    (type === "image/jpeg" &&
      data[0] === 255 &&
      data[1] === 216 &&
      data[2] === 255) ||
    (type === "image/png" &&
      data.subarray(0, 8).toString("hex") === "89504e470d0a1a0a");
  return matches ? "data:" + type + ";base64," + data.toString("base64") : null;
}
// Store each preview once for both devices, with no requests from the sandboxed report viewer.
export async function embedPhotos(
  html: string,
  plans: SlowSummary["plans"],
  domain: string,
) {
  const urls = photoSources(plans);
  const images = await Promise.all(
    urls.slice(0, 4).map(async (url, i) => {
      try {
        if (!html.includes(photoLink(url, i)) || !publicPage(url, domain))
          return "";
        const data = await imageData(url);
        return data
          ? ".repair-photo.pic-" +
              i +
              '::before{content:"";display:block;background:center/contain no-repeat url(' +
              data +
              ");width:108px;height:72px}"
          : "";
      } catch {
        return "";
      }
    }),
  );
  let left = REPORT_MAX_HTML_BYTES - new TextEncoder().encode(html).length - 20;
  let styles = "";
  for (const rule of sort(images, (a, b) => a.length - b.length)) {
    if (rule.length <= left) {
      styles += rule;
      left -= rule.length;
    }
  }
  return styles
    ? html.replace("</head>", () => "<style>" + styles + "</style></head>")
    : html;
}
