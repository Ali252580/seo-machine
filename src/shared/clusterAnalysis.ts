import {
  titleStopWords,
  normalizeTopicText,
  isEditorialPage,
  clusterLinkUrlKey,
  type DiscoveredClusterPage,
} from "./clusterPages";
import { pageTypeOf } from "./clusterPageType";
// Navigation folders, publishing boilerplate and dates are not topic evidence.
const ignoredTerms = new Set([
  ...titleStopWords,
  ..."blog blogs post posts page pages index html htm php archive archives category categories tag tags product products services article articles guide how with your from راهنما راهنمای آموزش معرفی مقالات وبلاگ اخبار نوشته صفحه صفحات دسته بندی خدمات محصولات قیمت خرید هزینه بهترین روش جامع کامل طراحی".split(
    " ",
  ),
]);
function topicTerms(value: string) {
  return new Set(
    normalizeTopicText(value)
      .replace(/(?:^| )نشتی(?= |$)/g, " نشت")
      .replace(/(?:^| )(لوله|سیم|کابل) کشی(?= |$)/g, " $1کشی")
      .split(" ")
      .filter(
        (word) =>
          word.length >= 2 &&
          !ignoredTerms.has(word) &&
          !/^\p{N}+$/u.test(word),
      ),
  );
}
// Service areas and site-wide titles are not evidence of a shared subject.
export const weakTerms = new Set(
  "تهران غرب شرق شمال جنوب مرکز منطقه مناطق محل محله شهر استان ایران فوری شبانه روزی تخصصی شرکت سایت رسمی آنلاین خدمات سرویس تعمیر تعمیرات نصب هزینه قیمت خرید سفارش فروش انواع جدید tehran iran north south east west services service local company best online".split(
    " ",
  ),
);

function editorialTerms(text: string) {
  const clean = text.split(/[|»«]|\s+[–—]\s+/)[0];
  return new Set([...topicTerms(clean)].filter((word) => !weakTerms.has(word)));
}

// Siblings already share an editor-approved parent. Outside the group, one
// surviving word must cover the entire subject on at least one side.
export function editorialOverlap(
  left: string,
  right: string,
  siblings = false,
) {
  const a = editorialTerms(left),
    b = editorialTerms(right);
  const hits = [...a].filter((word) => b.has(word)).length;
  if (hits === 1 && !siblings && Math.min(a.size, b.size) > 1) return 0;
  return hits;
}

// These are title cues, not a measured Google intent classification.
export function estimatedPageIntent(title: string) {
  const clean = normalizeTopicText(title.split(/[|»«]/)[0]);
  const cues = [
    ["تراکنشی", /(?:^| )(?:خرید|سفارش|رزرو|buy|order|book)(?: |$)/u],
    [
      "مقایسه‌ای",
      /(?:^| )(?:مقایسه|بهترین|بررسی|جایگزین|compare|comparison|best|review|vs)(?: |$)/u,
    ],
    [
      "آموزشی",
      /(?:^| )(?:راهنما|راهنمای|آموزش|نحوه|چگونه|چیست|چطور|guide|how|tutorial)(?: |$)/u,
    ],
  ] as const;
  const matches = cues.filter(([, expression]) => expression.test(clean));
  return matches.length === 1 ? matches[0][0] : undefined;
}
export const languagePath =
  /^(?:fa|en|ar|fr|tr|de|es|ru|zh|it|pt|ur)(?:[-_][a-z]{2})?$/;
export function differentLocales(
  left: DiscoveredClusterPage,
  right: DiscoveredClusterPage,
) {
  const a = description(left).locale,
    b = description(right).locale;
  return !!a && !!b && a !== b;
}
function describePage(page: DiscoveredClusterPage) {
  const cleanTitle = normalizeTopicText(page.title.split(/[|»«]/)[0]);
  const title = topicTerms(cleanTitle);
  const url = new URL(page.url);
  const path = url.pathname
    .split("/")
    .filter(Boolean)
    .map((part) => {
      try {
        return decodeURIComponent(part).normalize("NFKC").toLowerCase();
      } catch {
        return part;
      }
    });
  const slug = topicTerms(path.at(-1) ?? "");
  const queries = new Map(
    (page.gsc?.terms ?? []).map((term) => [normalizeTopicText(term), term]),
  );
  const queryTopics = [...queries].map(([key, label]) => ({
    key,
    label,
    tokens: topicTerms(key),
  }));
  return {
    title,
    cleanTitle,
    type: pageTypeOf(page),
    intent: estimatedPageIntent(page.title),
    utility:
      !isEditorialPage(page.url) ||
      /^(?:ورود|ورود به حساب کاربری|حساب کاربری|سبد خرید|تسویه حساب|login|sign in|checkout|cart)$/.test(
        cleanTitle,
      ) ||
      /^(?:wp-login\.php|login|checkout|cart|my-account)$/.test(
        path.at(-1) ?? "",
      ),
    locale: languagePath.test(path[0] ?? "")
      ? path[0].split(/[-_]/)[0]
      : undefined,
    queries,
    queryTopics,
    path,
    slug,
    host: url.hostname.replace(/^www\./, ""),
    identity: clusterLinkUrlKey(page.url) ?? page.url,
  };
}
const descriptions = new WeakMap<
  DiscoveredClusterPage,
  ReturnType<typeof describePage>
>();
export function description(page: DiscoveredClusterPage) {
  let value = descriptions.get(page);
  if (!value) {
    value = describePage(page);
    descriptions.set(page, value);
  }
  return value;
}
