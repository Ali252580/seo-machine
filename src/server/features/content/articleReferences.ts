import { load } from "cheerio";
import { getDomain } from "tldts";
import { normalizeTopicText } from "@/shared/contentClusters";
import { readPublicText } from "@/server/lib/scrape";

type Input = {
  keyword: string;
  selected: string[];
  results: { url: string; title: string; referringDomains: number | null }[];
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
export async function collectArticleReferences(
  domain: string,
  data: Input,
  read = readPublicText,
) {
  const tokens = [...new Set(words(data.keyword))];
  const relevance = (s: string) => {
    const normalized = normalizeTopicText(s);
    return tokens.filter((t) => normalized.includes(t)).length;
  };
  const ownHost = domain
    ? hostGroup(
        new URL(domain.includes("://") ? domain : "https://" + domain).hostname,
      )
    : "";
  const candidates = [
    ...data.selected.map((url) => ({
      url,
      title: "",
      referringDomains: null,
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
        return [{ url: url.href, host, reason, score, selected: row.selected }];
      } catch {
        return [];
      }
    })
    .sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const batch = candidates
    .filter((c) => {
      if (seen.has(c.host)) return false;
      seen.add(c.host);
      return true;
    })
    .slice(0, 3);
  const references = (
    await Promise.all(
      batch.map(async (c) => {
        try {
          const html = await read(c.url);
          if (!html) return [];
          const $ = load(html);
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
            .find("p")
            .toArray()
            .map((el) => $(el).text().replace(/\s+/g, " ").trim())
            .filter((t) => t.length >= 60);
          const paragraphs = [...new Set(parts)]
            .map((t, index) => ({ t, index, weight: relevance(t) }))
            .sort((a, b) => b.weight - a.weight || a.index - b.index);
          if (
            !paragraphs.length ||
            (!c.selected && !(relevance(title) || paragraphs[0].weight))
          )
            return [];
          const excerpt = paragraphs
            .slice(0, 2)
            .map((p) => p.t.slice(0, 240))
            .join(" ")
            .trim();
          return [
            { url: c.url, title: title || c.host, reason: c.reason, excerpt },
          ];
        } catch {
          return [];
        }
      }),
    )
  ).flat();
  return { attempted: batch.length, references };
}
