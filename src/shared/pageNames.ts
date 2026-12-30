// URL equivalence for looking up labels only. Never change the actual navigation target.
export function pageNameKey(value: string) {
  try {
    const u = new URL(value);
    return (
      u.host.toLowerCase().replace(/^www\./, "") +
      u.pathname
        .replace(/\/+$/, "")
        .replace(/%[a-f0-9]{2}/gi, (x) => x.toUpperCase()) +
      u.search
    );
  } catch {
    return value;
  }
}
export function cleanPageTitle(value?: string | null) {
  const title = value
    ?.replace(/<[^>]+>/g, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(?:8211|8212);/g, "–")
    .replace(/\s+/g, " ")
    .trim();
  if (!title || /^(?:https?:|\/|www\.|بدون عنوان$|%[a-f0-9]{2})/i.test(title))
    return "";
  return title;
}
export function shortPageLabel(value: string) {
  let label = "";
  try {
    const u = new URL(value);
    const parts = u.pathname.split("/").filter(Boolean);
    if (/^index\.(?:html?|php|aspx?)$/i.test(parts.at(-1) ?? "")) parts.pop();
    const segment = parts.at(-1);
    label = segment
      ? decodeURIComponent(segment)
          .replace(/\.(?:html?|php|aspx?)$/i, "")
          .replace(/[-_]+/g, " ")
          .trim()
      : "";
    if (!label || /%[a-f0-9]{2}/i.test(label))
      label = u.hostname.replace(/^www\./, "");
  } catch {
    try {
      label = new URL(value).hostname;
    } catch {
      label = value;
    }
  }
  return compactPageLabel(label);
}
export function compactPageLabel(label: string) {
  const characters = Array.from(label);
  return characters.length > 55
    ? characters.slice(0, 54).join("") + "…"
    : label;
}
