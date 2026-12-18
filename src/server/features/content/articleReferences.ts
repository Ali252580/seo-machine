import { load } from "cheerio";
import { getDomain } from "tldts";
import { normalizeTopicText } from "@/shared/contentClusters";
import { readPublicText } from "@/server/lib/scrape";

type Input = {
  keyword: string;
  selected: string[];
  competitors?: string[];
  deep?: boolean;
  results: {
    url: string;
    title: string;
    referringDomains: number | null;
    rank?: number;
    description?: string;
    translatedTopic?: string;
  }[];
};
const words = (s: string) =>
  normalizeTopicText(s)
    .split(" ")
    .filter(
      (t) =>
        t.length > 1 &&
        ![
          "برای",
          "های",
          "است",
          "چیست",
          "چگونه",
          "with",
          "for",
          "the",
          "and",
        ].includes(t),
    );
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
export async function collectArticleReferences(
  domain: string,
  data: Input,
  read = readPublicText,
) {
  const tokens = [...new Set(words(data.keyword))];
  const translations = [
    ...new Set(data.results.flatMap((r) => words(r.translatedTopic ?? ""))),
  ].slice(0, 8);
  const internationalMatch = (s: string) => {
    const text = new Set(words(s));
    return (
      translations.length > 0 &&
      translations.filter((t) => text.has(t)).length >=
        Math.min(2, translations.length)
    );
  };
  const relevance = (s: string) => {
    const normalized = normalizeTopicText(s);
    const matches = tokens.filter((t) => normalized.includes(t)).length;
    if (!data.deep) return matches;
    return (
      (matches >= Math.min(2, tokens.length) ? matches : 0) +
      (internationalMatch(s) ? 2 : 0)
    );
  };
  const ownHost = domain
    ? hostGroup(
        new URL(domain.includes("://") ? domain : "https://" + domain).hostname,
      )
    : "";
  const competitorHosts = (data.competitors ?? []).flatMap((name) => {
    try {
      return [
        new URL(
          name.includes("://") ? name : "https://" + name,
        ).hostname.replace(/^www\./, ""),
      ];
    } catch {
      return [];
    }
  });
  const candidates = [
    ...data.selected.map((url) => ({
      url,
      title: "",
      referringDomains: null,
      rank: undefined,
      description: "",
      selected: true,
    })),
    ...data.results.map((row) => ({ ...row, selected: false })),
  ]
    .flatMap((row, index) => {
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
    })
    .sort((a, b) => b.score - a.score);
  const limit = data.deep ? 5 : 3;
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
      .filter((c) => c.competitor && c.topical)
      .slice(0, 8)) {
      if (batch.filter((b) => b.competitor).length >= 2) break;
      add(c);
    }
  }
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
    candidates
      .filter((c) => c.topical && c.rank > 0)
      .sort((a, b) => a.rank - b.rank)
      .forEach(add);
  candidates.filter((c) => !data.deep || c.topical).forEach(add);
  const readBatch = async (batch: typeof candidates) =>
    (
      await Promise.all(
        batch.map(async (c) => {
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
              "script,style,noscript,nav,footer,header,aside,form,[hidden]",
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
            const parts = root
              .find("p, li, blockquote, td")
              .toArray()
              .map((el) => $(el).text().replace(/\s+/g, " ").trim())
              .filter((t) => t.length >= 60);
            const paragraphs = [...new Set(parts)]
              .map((t, index) => ({ t, index, weight: relevance(t) }))
              .sort((a, b) => b.weight - a.weight || a.index - b.index);
            if (
              !paragraphs.length ||
              ((data.deep || !c.selected) &&
                !(relevance(title) || paragraphs[0].weight))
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
            const excerpt = paragraphs
              .slice(0, data.deep ? 4 : 2)
              .map((p) => p.t.slice(0, 240))
              .join(" ")
              .trim();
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
                url: c.url,
                title: title || c.host,
                reason:
                  c.translated && internationalMatch(title + " " + excerpt)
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
  if (data.deep && references.length < 2) {
    const extra: typeof candidates = [];
    for (const c of candidates) {
      if (!c.topical || seen.has(c.host)) continue;
      extra.push(c);
      seen.add(c.host);
      if (extra.length === 2) break;
    }
    attempted += extra.length;
    references.push(...(await readBatch(extra)));
  }
  return { attempted, references };
}
