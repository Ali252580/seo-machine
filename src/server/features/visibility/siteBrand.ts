import { readPage, absolute, plain, type Link } from "./brandPage";
import robotsParser from "robots-parser";
import { clean, type Profile } from "@/shared/visibility/profile";

import { publicUrl, urlKey } from "./urls";

type Page = NonNullable<ReturnType<typeof readPage>>;
const about = /^(?:about(?: us)?|درباره(?: ما)?|معرفی شرکت)$/i;
const contact = /^(?:contact(?: us)?|تماس(?: با)?(?: ما)?|ارتباط با ما)$/i;
const catalog =
  /^(?:our )?(?:services?|products?|solutions|shop|خدمات|سرویس ها|محصولات|فروشگاه)(?: ما)?$/i;
const service =
  /^(?:طراحی|تعمیر|نصب|اجرای?|لوله|تشخیص|سیم|سرویس|تعویض|آموزش|خرید|فروش|مشاوره|تولید|ساخت|ارسال|خدمات|برقکاری|برق کاری|بازسازی|تامین|رفع|درمان|کاشت|چاپ|واردات|توسعه|سئو|نگهداری|پشتیبانی فنی|تهیه|اجاره)(?: |$)/;
function distinct(items: string[], limit: number) {
  const found = new Set<string>();
  return items
    .filter((v) => {
      const key = clean(v);
      if (!key || found.has(key)) return false;
      found.add(key);
      return true;
    })
    .slice(0, limit);
}
// Keep the first (approved) spelling. Ignore joiners, spacing and generic modifiers
// for comparison only. A combined service is redundant only if both are known.
function serviceList(values: string[]) {
  const key = (value: string) =>
    clean(value)
      .replace(/(?:^| )(?:انواع|تخصصی|خدمات)(?= )/g, "")
      .replace(/[\s‌-]/g, "");
  const result: string[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    const text = value.replace(/‌\s+/g, "‌").trim();
    const id = key(text);
    if (!id || seen.has(id)) continue;
    const pair = clean(text).match(/^(.+ )(\S+) و (\S+)$/);
    if (
      pair &&
      seen.has(key(pair[1] + pair[2])) &&
      seen.has(key(pair[1] + pair[3]))
    )
      continue;
    seen.add(id);
    result.push(text);
    if (result.length === 20) break;
  }
  return result;
}
function kind(link: Link, pattern: RegExp) {
  const last =
    decodeURIComponent(new URL(link.url).pathname)
      .split("/")
      .filter(Boolean)
      .pop() ?? "";
  return [last, link.label].some((v) =>
    pattern.test(clean(v.replace(/[-_]/g, " "))),
  );
}
function meaningful(page: Page, shared: Set<string>) {
  if (page.demo) return false;
  const prose = [...new Set(page.body)].filter((s) => !shared.has(s)).join(" ");
  return (
    prose.replace(/[^\p{L}]/gu, "").length >= 85 &&
    new Set(prose.split(/\s+/)).size >= 16
  );
}
async function readInOrder(
  urls: string[],
  read: (url: string) => Promise<Page | null>,
) {
  let next = 0;
  const pages: (Page | null)[] = [];
  async function worker() {
    while (next < urls.length) {
      const index = next++;
      pages[index] = await read(urls[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, urls.length) }, worker));
  return pages;
}
export async function collectBrand(
  host: string,
  fetchPage: (url: string) => Promise<Response>,
  preferred: string[] = [],
) {
  const restricted = /\b(?:noindex|none|nosnippet|max-snippet:\s*0)\b/i;
  const origin = "https://" + host;
  const robots = await fetchPage(origin + "/robots.txt");
  if (!robots.ok && ![404, 410].includes(robots.status)) return null;
  const rules = robotsParser(
    origin + "/robots.txt",
    robots.ok ? await robots.text() : "",
  );
  const allowed = (url: string) =>
    !!publicUrl(url, host) &&
    new URL(url).origin === origin &&
    rules.isAllowed(url, "OpenSEO-Audit") !== false;
  async function get(url: string) {
    try {
      for (let hop = 0; hop < 3 && allowed(url); hop++) {
        const res = await fetchPage(url);
        if (res.status >= 300 && res.status < 400) {
          const next = absolute(res.headers.get("location") ?? "", url);
          if (!next) return null;
          url = next.href;
          continue;
        }
        if (
          res.status !== 200 ||
          restricted.test(res.headers.get("x-robots-tag") ?? "") ||
          !/(?:text\/html|application\/xhtml\+xml)/i.test(
            res.headers.get("content-type") ?? "",
          )
        )
          return null;
        return readPage(url, await res.text());
      }
    } catch {
      /* A failed page must not invalidate other evidence. */
    }
    return null;
  }
  const home = await get(origin + "/");
  if (!home || !meaningful(home, new Set())) return null;
  const targets = new Set<string>();
  for (const pattern of [about, contact, catalog]) {
    const target = home.links.find((l) => kind(l, pattern));
    if (target) targets.add(target.url);
  }
  const candidates = new Set<string>();
  const add = (url: string) => {
    const u = publicUrl(urlKey(url), host);
    if (
      u &&
      allowed(u) &&
      u !== home.url &&
      !targets.has(u) &&
      !/(?:^|\/)(?:author|tag|category|page|sample-page|privacy-policy|wp-content|blog)(?:\/|$)/i.test(
        new URL(u).pathname,
      )
    )
      candidates.add(u);
  };
  preferred.slice(0, 4).forEach(add);
  // Fill idle slots with known service pages while the directory loads.
  // Keep the source order stable even if the responses arrive out of order.
  const early = [...candidates].slice(0, 4 - targets.size);
  const started = new Map([...targets, ...early].map((url) => [url, get(url)]));
  const results = await Promise.all(
    [...targets].map((url) => started.get(url) ?? null),
  );
  const shared = new Set(home.body);
  const pages = [
    home,
    ...results.filter((p): p is Page => {
      if (!p || !meaningful(p, shared)) return false;
      p.body.forEach((text) => shared.add(text));
      return true;
    }),
  ];
  const find = (pattern: RegExp) =>
    pages
      .slice(1)
      .find(
        (p) =>
          kind({ url: p.url, label: p.h1 }, pattern) ||
          home.links.some((l) => l.url === p.url && kind(l, pattern)),
      );
  const directory = find(catalog);
  for (const l of [...home.links, ...(directory?.links ?? [])]) {
    if (
      service.test(clean(l.label)) ||
      /\/(?:products?|services?|solutions|shop|[\w-]+-services)\//i.test(
        l.url,
      ) ||
      (directory?.links.includes(l) && !home.links.some((x) => x.url === l.url))
    )
      add(l.url);
  }
  const choices = [...candidates].slice(0, 8);
  const priority: Page[] = [];
  const fetched = await readInOrder(
    choices,
    (url) => started.get(url) ?? get(url),
  );
  for (const page of fetched) {
    if (
      !page ||
      !meaningful(page, shared) ||
      pages.some((p) => p.url === page.url) ||
      priority.some(
        (p) => p.url === page.url || (clean(p.h1) === clean(page.h1) && p.h1),
      )
    )
      continue;
    page.body.forEach((s) => shared.add(s));
    priority.push(page);
  }
  return {
    home,
    about: find(about),
    contact: find(contact),
    directory,
    pages,
    priority: priority.slice(0, 6),
    excluded:
      targets.size + choices.length - (pages.length - 1) - priority.length,
  };
}

type Source = NonNullable<Awaited<ReturnType<typeof collectBrand>>>;
function business(
  site: Source,
  description: string,
  org: string[],
  name: string,
  previous?: Profile,
) {
  const { home, directory, priority } = site;
  const fa = /[آ-ی]/.test(description);
  const areaText = [
    description,
    ...home.title,
    ...(directory?.headings ?? []),
    ...priority.map((p) => p.h1),
  ].join(" ");
  const zones = Array.from(
    areaText.matchAll(
      /(?:^|\s)(?:در |خدمات |محدوده )?((?:غرب|شرق|شمال|جنوب|مرکز)(?: غرب| شرق)? [آ-ی]{3,15})(?=[\s،.؛]|$)/g,
    ),
    (m) => m[1],
  );
  const local = Array.from(
    areaText.matchAll(
      /(?:در|محدوده|سراسر) (تهران|کرج|قم|تبریز|مشهد|شیراز|اصفهان|اهواز|رشت|یزد|کرمان|اراک|ایران)(?=[\s،.؛]|$)/g,
    ),
    (m) => m[1],
  );
  const regions = distinct(
    [
      ...site.pages.flatMap((p) => p.areas),
      ...zones,
      ...local,
      ...(previous?.regions ?? []),
    ],
    20,
  );
  const concise = (s: string) =>
    plain(
      s
        .split(/\s+[|–—-]\s+|،|؛|[:؟!]/)[0]
        .replace(/\s+(?:در|in) [^،]{1,28}$/i, "")
        .replace(/^خدمات\s+(?=\S+ )/, "")
        .trim(),
      72,
    );
  const detail = priority
    .map((p) => concise(p.h1 || p.title[0] || ""))
    .filter((v) => !fa || service.test(clean(v)));
  const listed =
    description
      .match(/(?:شامل|از جمله|including)\s+([^.;؛。]{4,230})/i)?.[1]
      ?.split(/\s+(?:با|برای|را)\s+/)[0]
      ?.split(/،|,| و (?=تجهیزات|برق|تعمیر|نصب|طراحی|تولید|فروش|لوله)/) ?? [];
  const topics = [...home.headings, ...(directory?.headings ?? [])].filter(
    (t) =>
      service.test(clean(t)) &&
      !/ونگهداری|خدمات (?:فوری|ما)|چرا|ساعت|راهنما|تماس|کلیک|درخواست|نحوه|چگونه/.test(
        t,
      ),
  );
  const services = serviceList(
    [
      ...(previous?.services ?? []),
      ...site.pages.flatMap((p) => p.offerings),
      ...listed.map((x) => plain(x.trim(), 65)),
      ...topics.map(concise),
      ...detail,
    ].filter(
      (s) =>
        s.length > 2 &&
        !catalog.test(clean(s)) &&
        !/(?: و| یا| در| با| برای| از| به| از جمله| ها|،)$/.test(s),
    ),
  );
  const activity =
    plain(
      description.match(
        /^(?:ارائه(?:‌ی|ٔ)? )?((?:خدمات|تولید|طراحی|فروشگاه|فروش|عرضه)\s+.{2,48}?)(?: در | شامل | با |،|\.| برای )/,
      )?.[1],
    ) ||
    previous?.activity ||
    home.title.find((s) => !org.includes(s) && clean(s) !== clean(name)) ||
    services.slice(0, 2).join("، ").slice(0, 140) ||
    name;
  return { activity, services, regions };
}
export function siteDraft(
  site: Source,
  project: { projectName: string; locale: string; market: string },
  previous?: Profile,
) {
  const { home, priority } = site;
  const host = new URL(home.url).hostname.replace(/^www\./, "");
  const org = distinct(
    site.pages.flatMap((p) => p.names),
    8,
  );
  const label = plain(project.projectName, 65);
  const matchesDomain =
    !!label &&
    clean(label).replace(/[\s-]/g, "") === host.split(".")[0].replace(/-/g, "");
  const name =
    (matchesDomain ? label : "") || org[0] || label || home.title[0] || host;
  const lang = home.lang || project.locale;
  const heading =
    home.h1.length <= 55 &&
    org.some((n) =>
      clean(n)
        .split(" ")
        .some((w) => w.length >= 4 && clean(home.h1).includes(w)),
    )
      ? home.h1
      : "";
  const latin = /^[a-z][a-z0-9 .-]*$/i.test(name)
    ? name
    : org.find((n) => /^[a-z][a-z0-9 .-]*$/i.test(n)) || previous?.latin || "";
  const aliases = distinct(
    [
      ...org,
      heading,
      previous?.name ?? "",
      ...(previous?.aliases ?? []),
    ].filter((n) => clean(n) !== clean(name) && clean(n) !== clean(latin)),
    15,
  );
  const description =
    home.description ||
    site.about?.description ||
    site.about?.paragraphs[0] ||
    home.paragraphs[0] ||
    previous?.description ||
    home.title.join(" – ");
  const { activity, services, regions } = business(
    site,
    description,
    org,
    name,
    previous,
  );
  const pages = priority.flatMap((p) => {
    const existing = previous?.pages.find(
      (item) =>
        urlKey(publicUrl(item.url, new URL(home.url).hostname) ?? "") ===
        urlKey(p.url),
    );
    const topic =
      existing?.topic || plain((p.h1 || p.title[0] || "").split(/[:|]/)[0]);
    return topic
      ? [
          {
            url: decodeURI(p.url),
            topic,
            question: existing?.question ?? "",
            answer: existing?.answer ?? "",
          },
        ]
      : [];
  });
  return {
    name,
    latin,
    aliases,
    locale: lang,
    market: project.market || previous?.market || "",
    description: plain(description, 600),
    activity,
    about: site.about ? decodeURI(site.about.url) : "",
    contact: site.contact ? decodeURI(site.contact.url) : "",
    regions,
    services,
    pages,
    social: distinct(
      [...site.pages.flatMap((p) => p.social), ...(previous?.social ?? [])],
      10,
    ),
    sources: site.pages.map((page) => ({
      url: page.url,
      title: page.h1 || page.title[0] || "",
    })),
    excluded: site.excluded,
    projectLabel: matchesDomain,
  };
}
