import { sortBy } from "remeda";
import {
  articleMatchers,
  evidenceExcerpt,
  sourceLanguage,
  type SourceInput,
} from "./articleSourceMatch";
import { load } from "cheerio";
import { getDomain } from "tldts";
import { normalizeTopicText } from "@/shared/contentClusters";
import { readPublicText } from "@/server/lib/scrape";

const hostGroup = (host: string) =>
  getDomain(host, { allowPrivateDomains: true }) ?? host;
const commercePath =
  /\/(?:products?|services?|shop|store|catalog(?:ue)?|solutions|فروشگاه|محصولات|خدمات)(?:\/|$)/i;
const commerceText =
  /(?:manufacturer|supplier|our products|our services|our systems|request a quote|تولید کننده|تولیدکننده|تامین کننده|محصولات ما|خدمات ما|فروشگاه|درخواست پیش فاکتور)/i;
function decodedPath(url: URL) {
  try {
    return decodeURIComponent(url.pathname);
  } catch {
    return url.pathname;
  }
}
function usefulPassage(text: string, deep = false) {
  return (
    text.length >= 60 &&
    (!deep ||
      !/(?:تماس بگیرید|همین حالا سفارش|مشاوره رایگان|برای خرید کلیک|accept (?:all )?cookies|request a quote|sign up for|subscribe to|contact us today)/iu.test(
        text,
      ))
  );
}
function evidenceSections(
  $: ReturnType<typeof load>,
  root: ReturnType<ReturnType<typeof load>>,
) {
  // Keep a short supporting passage with its own heading. Never attribute a
  // paragraph from the next section to the heading above it.
  const sections: { heading: string; text: string }[] = [];
  let heading = "";
  root.find("h2,h3,p,td,li").each((_, el) => {
    const block = $(el);
    const text = block.text().replace(/\s+/gu, " ").trim();
    if (block.is("h2,h3")) {
      heading =
        /اشتراک گذاری|دیدگاه|تاریخ انتشار|مقالات مرتبط|مطالب مرتبط|تماس با|post date|related posts/i.test(
          text,
        )
          ? ""
          : text.slice(0, 96);
      return;
    }
    if (
      !heading ||
      !usefulPassage(text, true) ||
      block.find("a").text().length > text.length / 2
    )
      return;
    if (
      !sections.some(
        (s) => s.heading === heading || s.text === text.slice(0, 320),
      )
    )
      sections.push({ heading, text: text.slice(0, 320) });
    heading = "";
    if (sections.length >= 14) return false;
  });

  return sections;
}
function competitorHost(name: string) {
  try {
    return [
      new URL(name.includes("://") ? name : "https://" + name).hostname.replace(
        /^www\./,
        "",
      ),
    ];
  } catch {
    return [];
  }
}

export async function collectArticleReferences(
  domain: string,
  data: SourceInput,
  read = readPublicText,
) {
  const { relevance, internationalMatch, translations } = articleMatchers(
    domain,
    data,
  );
  const ownHost = domain
    ? hostGroup(
        new URL(domain.includes("://") ? domain : "https://" + domain).hostname,
      )
    : "";
  const competitorHosts = (data.competitors ?? []).flatMap(competitorHost);
  const candidates = sortBy(
    [
      ...data.selected.map((url) => ({
        url,
        title: "",
        referringDomains: null,
        rank: undefined,
        description: "",
        selected: true,
      })),
      ...data.results.map((row) => ({ ...row, selected: false })),
    ].flatMap((row, index) => {
      try {
        const url = new URL(row.url);
        const host = hostGroup(url.hostname);
        if (
          !/^https?:$/.test(url.protocol) ||
          url.username ||
          url.password ||
          url.port ||
          host === ownHost ||
          !host.includes(".")
        )
          return [];
        url.hash = "";
        const institution =
          /(?:^|\.)(?:edu|gov)(?:\.[a-z]{2})?$|\.(?:ac|govt)\.[a-z]{2}$/i.test(
            url.hostname,
          );
        const competitor = competitorHosts.some(
          (d) => url.hostname === d || url.hostname.endsWith("." + d),
        );
        const snippet = row.title + " " + (row.description ?? "");
        const path = decodedPath(url);
        const topical = relevance(snippet + " " + path) > 0;
        const rank = row.rank ?? 0;
        const prominent =
          (rank > 0 && rank <= 10) || (row.referringDomains ?? 0) > 0;
        const businessCue =
          commercePath.test(path) ||
          commerceText.test(normalizeTopicText(snippet));
        const commercialCandidate =
          !institution && topical && (competitor || (prominent && businessCue));
        const reason = row.selected
          ? "انتخاب شما"
          : institution
            ? "دامنهٔ دانشگاهی یا دولتی"
            : (row.referringDomains ?? 0) > 0
              ? "نتیجهٔ جست‌وجو با دامنه‌های ارجاع‌دهنده"
              : "نتیجهٔ مرتبط جست‌وجو";
        const score = row.selected
          ? 1000 - index
          : relevance(row.title) * 4 +
            (institution ? 12 : 0) +
            Math.min(5, Math.log2(1 + (row.referringDomains ?? 0))) -
            index / 100;
        return [
          {
            url: url.href,
            host,
            reason,
            score,
            selected: row.selected,
            institution,
            translated: internationalMatch(snippet + " " + path),
            competitor,
            prominent,
            commercialCandidate,
            rank,
            referrals: row.referringDomains ?? 0,
            topical,
          },
        ];
      } catch {
        return [];
      }
    }),
    (c) => -c.score,
  );
  const limit = data.deep ? Math.max(5, Math.min(8, data.breadth ?? 5)) : 3;
  const seen = new Set<string>();
  const batch: typeof candidates = [];
  function add(c: (typeof candidates)[number] | undefined) {
    if (!c || batch.length >= limit || seen.has(c.host)) return;
    seen.add(c.host);
    batch.push(c);
  }
  candidates.filter((c) => c.selected).forEach(add);
  if (data.deep) {
    add(
      candidates.find(
        (c) => c.translated && c.institution && !seen.has(c.host),
      ) ?? candidates.find((c) => c.translated && !seen.has(c.host)),
    );
    for (const c of candidates
      .filter((item) => item.competitor && item.topical)
      .slice(0, 8)) {
      if (batch.filter((b) => b.competitor).length >= 2) break;
      add(c);
    }
  }
  if (
    data.deep &&
    /[آ-ی]/u.test(data.keyword) &&
    !batch.some((c) => !c.translated && c.topical)
  )
    add(
      candidates.find((c) => !c.translated && c.topical && !seen.has(c.host)),
    );
  if (!batch.some((c) => c.institution))
    add(
      candidates.find((c) => c.institution && c.topical && !seen.has(c.host)),
    );
  if (!batch.some((c) => c.competitor || c.commercialCandidate)) {
    const businesses = candidates.filter(
      (c) => c.commercialCandidate && !seen.has(c.host),
    );
    add(businesses.find((c) => c.competitor) ?? businesses[0]);
  }
  if (data.deep)
    sortBy(
      candidates.filter((c) => c.topical && c.rank > 0),
      (c) => c.rank,
    ).forEach(add);
  candidates.filter((c) => !data.deep || c.topical).forEach(add);
  const readBatch = async (pages: typeof candidates) =>
    (
      await Promise.all(
        pages.map(async (c) => {
          try {
            const html = await read(c.url);
            if (!html) return [];
            const $ = load(html);
            // A vendor-like search snippet alone is insufficient to label a publisher a business.
            const siteCatalog = $(
              "nav a[href],header a[href],[role=navigation] a[href]",
            )
              .toArray()
              .some((a) => {
                try {
                  const u = new URL($(a).attr("href")!, c.url);
                  return (
                    /^https?:$/.test(u.protocol) &&
                    hostGroup(u.hostname) === c.host &&
                    (commercePath.test(decodedPath(u)) ||
                      /^(?:محصولات(?: ما)?|خدمات ما|فروشگاه|our (?:products|services)|shop|product catalog)$/.test(
                        normalizeTopicText($(a).text()),
                      ))
                  );
                } catch {
                  return false;
                }
              });
            const vendorPage =
              commercePath.test(decodedPath(new URL(c.url))) || siteCatalog;
            $(
              "script,style,noscript,nav,footer,header,aside,form,[hidden],.related-posts,.related-post,.ad-related,.related,.yarpp-related,.elementor-widget-posts,.comments,.comment-list,.post-navigation",
            ).remove();
            const main = $("article,main,[role=main]").first();
            const root = main.length ? main : $("body");
            const title = (
              $("title").first().text() || root.find("h1").first().text()
            )
              .replace(/\s+/g, " ")
              .trim()
              .slice(0, 120);
            if (
              /^(just a moment|access denied|attention required|checking your browser|page not found|صفحه یافت نشد)\b/i.test(
                title,
              )
            )
              return [];
            const sections = evidenceSections($, root);
            const parts = root
              .find("p, li, blockquote, td")
              .toArray()
              .map((el) => $(el).text().replace(/\s+/g, " ").trim())
              .filter((t) => usefulPassage(t, data.deep));
            const paragraphs = sortBy(
              [...new Set(parts)].map((t, index) => ({
                t,
                index,
                weight: relevance(t),
              })),
              (p) => -p.weight,
              (p) => p.index,
            );
            if (
              !paragraphs.length ||
              ((data.deep || !c.selected) &&
                !(paragraphs[0].weight || (!data.deep && relevance(title))))
            )
              return [];
            const headings = [
              ...new Set(
                root
                  .find("h2,h3")
                  .toArray()
                  .map((el) =>
                    $(el).text().replace(/\s+/g, " ").trim().slice(0, 64),
                  )
                  .filter(Boolean),
              ),
            ].slice(0, data.deep ? 10 : 5);
            const formats = [
              ["ol", "مراحل شماره‌دار"],
              ["ul", "فهرست"],
              ["table", "جدول"],
              ["details", "بخش بازشونده"],
            ] as const;
            const structure = {
              headings,
              formats: formats
                .filter(([selector]) => root.find(selector).length > 0)
                .map(([, label]) => label),
            };
            const excerpt = data.deep
              ? evidenceExcerpt(
                  paragraphs.slice(0, 8).map((p) => p.t),
                  relevance,
                )
              : paragraphs
                  .slice(0, 2)
                  .map((p) => p.t.slice(0, 240))
                  .join(" ")
                  .trim();
            const language = sourceLanguage(excerpt);
            const commercial =
              !c.institution &&
              vendorPage &&
              (c.competitor || c.prominent || c.selected);
            const reason =
              commercial || c.competitor
                ? [
                    c.selected ? "انتخاب شما" : "",
                    c.competitor ? "رقیب ثبت‌شدهٔ پروژه" : "",
                    commercial ? "وب‌سایت دارای بخش محصولات یا خدمات" : "",
                    c.rank > 0
                      ? `رتبهٔ ${c.rank.toLocaleString("fa-IR")} برای این جست‌وجو`
                      : "",
                    c.referrals > 0
                      ? `${c.referrals.toLocaleString("fa-IR")} دامنهٔ ارجاع‌دهنده به صفحه`
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : c.reason;
            return [
              {
                language,
                sections,
                url: c.url,
                title: title || c.host,
                reason:
                  language === "en" &&
                  c.translated &&
                  internationalMatch(title + " " + excerpt)
                    ? "مرجع انگلیسی مرتبط · " + reason
                    : reason,
                commercial,
                excerpt,
                structure,
              },
            ];
          } catch {
            return [];
          }
        }),
      )
    ).flat();
  const references = await readBatch(batch);
  let attempted = batch.length;
  if (data.deep && references.length < limit) {
    const bilingual = translations.length > 0 && /[آ-ی]/u.test(data.keyword);
    const extra: typeof candidates = [];
    // A failed first URL must not disqualify the competitor's entire domain.
    const attemptedUrls = new Set(batch.map((c) => c.url));
    for (const c of batch)
      if (!references.some((r) => r.url === c.url)) seen.delete(c.host);
    function reserve(candidate: (typeof candidates)[number]) {
      if (
        !candidate.topical ||
        attemptedUrls.has(candidate.url) ||
        seen.has(candidate.host) ||
        extra.length >= Math.min(2, limit - references.length)
      )
        return;
      extra.push(candidate);
      seen.add(candidate.host);
    }
    // If the first English or local article was unreadable, try a different
    // host even when the other language already met the overall minimum.
    for (const locale of ["en", "fa"] as const) {
      if (!bilingual || references.some((r) => r.language === locale)) continue;
      const initial = extra.length;
      for (const candidate of candidates) {
        if (candidate.translated === (locale === "en")) reserve(candidate);
        if (extra.length > initial) break;
      }
    }
    candidates.forEach(reserve);
    attempted += extra.length;
    references.push(...(await readBatch(extra)));
  }
  return { attempted, references };
}
