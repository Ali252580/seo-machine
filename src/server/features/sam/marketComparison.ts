import { host } from "./marketTargets";
import type { Page } from "./marketRead";
export const clean = (v: string) =>
  v
    .replace(/https?:\/\/\S+|[<>[\]*#_`]/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 420);
export const normalize = (v: string) =>
  v
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\s‌]+/g, " ")
    .trim();
const joinTerms = (words: string[]) =>
  words.slice(0, 6).join("، ") || "موردی پیدا نشد";
export function compareObserved(
  home: Pick<Page, "title" | "excerpt">,
  page: Page,
) {
  const title = clean(home.title),
    other = clean(page.title);
  if (!title || !other || !page.excerpt.trim() || !home.excerpt.trim())
    return "";
  const tokens = (s: string) =>
    new Set(
      normalize(s)
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter(
          (w) =>
            w.length >= 3 &&
            ![
              "برای",
              "شرکت",
              "ترین",
              "های",
              "تولید",
              "کننده",
              "اولین",
              "است",
              "این",
              "خدمات",
              "the",
              "and",
            ].includes(w),
        ),
    );
  const project = tokens(title),
    rival = tokens(other);
  const common = [...rival].filter((t) => project.has(t));
  const distinct = [...rival].filter((t) => !project.has(t));

  return [
    "**" + host(page.url) + "**",
    page.url,
    "مقایسهٔ مستقیم صفحات · تحلیل مدل برای این دامنه قابل استفاده نبود.",
    "عنوان پروژه · " + title,
    "عنوان طرف مقایسه · " + other,
    "واژه‌های مشترک عنوان‌ها · " + joinTerms(common),
    "واژه‌های متمایز در عنوان طرف مقابل · " + joinTerms(distinct),
    "نمونهٔ متن مقصد · " + clean(page.excerpt).slice(0, 180),
    "اقدام پیشنهادی · ابتدا استقلال برند و هم‌پوشانی خدمات را تأیید کنید. فقط اگر عبارت متمایز به خدمت واقعی شما مربوط است، وضوح نام آن خدمت را در عنوان صفحهٔ متناظر بررسی کنید.",
  ].join("\n\n");
}
