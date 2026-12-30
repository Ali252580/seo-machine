import { host } from "./marketTargets";
const normalized = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/ي|ى/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[۰-۹٠-٩]/g, (n) => String(n.charCodeAt(0) % 16))
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const site = (s: string) => host(s.includes("://") ? s : "https://" + s);
const brand = (url: string) =>
  normalized(site(url).split(".")[0]).replaceAll(" ", "");
function mentions(text: string, own: string) {
  const b = brand(own);
  return b.length >= 4 && normalized(text).replaceAll(" ", "").includes(b);
}
type External = {
  url: string;
  title: string;
  excerpt: string;
  outbound?: string[];
};
export function identity(p: External, own: string, registered: boolean) {
  const h = host(p.url),
    root = site(own);
  if (h === root || h.endsWith("." + root)) return "OWN_BRAND";
  if (mentions(p.title + " " + h, own)) return "AFFILIATE_UNKNOWN";
  if (/دایرکتوری|بانک مشاغل|فهرست شرکت|directory/i.test(p.title))
    return "DIRECTORY";
  if (/خبرگزاری|مجله|روزنامه|news|magazine/i.test(p.title))
    return "SERP_PUBLISHER";
  if (/تامین کننده|تولیدکننده|تولید کننده|supplier/i.test(p.title))
    return "SUPPLIER";
  return registered ? "DIRECT_BUSINESS" : "UNKNOWN";
}
export const classifications = {
  AFFILIATE_UNKNOWN: "وابستگی نامشخص",
  OWN_BRAND: "دامنهٔ خود سایت",
  SERP_PUBLISHER: "رسانه",
  SUPPLIER: "تأمین‌کننده",
  DIRECTORY: "فهرست مشاغل",
  UNKNOWN: "شباهت موضوعی",
  DIRECT_BUSINESS: "رقیب ثبت‌شده",
};
export function relation(p: External, own: string) {
  const root = site(own);
  if (p.outbound?.some((h) => h === root || h.endsWith("." + root)))
    return "existing_link";
  const text = p.title + " " + p.excerpt;
  if (mentions(text, own)) return "unlinked_mention";
  if (/عضویت|ثبت شرکت|دایرکتوری|directory/i.test(text))
    return "directory_candidate";
  if (/تحریریه|ارسال مقاله|write for us/i.test(text))
    return "potential_editorial";
  return "unknown";
}
export const capability = (locationCode: number) => ({
  onPage: true,
  maps: locationCode === 2364 ? "unavailable" : "unverified",
});
export function termMap(rows: { query: string; url: string }[], own: string) {
  const seen = new Set<string>();
  const all = rows.map((r) => normalized(r.query));
  return rows.map((r, i) => {
    const q = all[i],
      id = q + "|" + r.url;
    const reason = !q
      ? "invalid"
      : seen.has(id)
        ? "duplicate"
        : mentions(q, own)
          ? "brand"
          : "candidate";
    seen.add(id);
    const intent = /قیمت|خرید|سفارش|نصاب|هزینه/.test(q)
      ? "تجاری"
      : /چگونه|چرا|آموزش|علت/.test(q)
        ? "آموزشی"
        : "نیازمند بررسی";
    return {
      ...r,
      id: i + 1,
      reason,
      intent,
      multi:
        reason === "candidate" &&
        rows.some((b, j) => all[j] === q && r.url !== b.url),
    };
  });
}
function topicWords(s: string) {
  return [
    ...new Set(
      normalized(s)
        .replace(/آب دادن|چکه کردن|نشتی/g, "نشت")
        .replace(/هوا گیری/g, "هواگیری")
        .split(" ")
        .filter(
          (w) =>
            w.length > 1 &&
            ![
              "بعد",
              "از",
              "پس",
              "علت",
              "آموزش",
              "چرا",
              "برای",
              "چگونه",
              "روش",
              "های",
            ].includes(w),
        ),
    ),
  ];
}
export function topicRoute(
  term: string,
  pages: { title: string; url: string }[],
  complete: boolean,
) {
  const words = topicWords(term);
  const matches = pages.flatMap((page) => {
    const tokens = topicWords(page.title);
    const common = words.filter((w) => tokens.includes(w)).length;
    if (common < 2 || common / words.length < 0.66) return [];
    return [{ ...page, exact: common === words.length }];
  });
  const action = matches.some((p) => p.exact)
    ? "update_existing"
    : matches.length
      ? "expand_section"
      : complete
        ? "new_page"
        : "needs_research";
  return { action, matches };
}
