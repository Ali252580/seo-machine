import { getDomain } from "tldts";
import { normalizeTopicText } from "./contentClusters";
import type { WritingProfile } from "./writingProfiles";

type Source = {
  url: string;
  structure?: { headings: string[]; formats: string[] };
};
type Query = { keys?: string[] | null; impressions: number; clicks: number };

const nextAction: Record<WritingProfile, string> = {
  guide: "اجرای اولین مرحله و بررسی نتیجه",
  comparison: "سنجش دو گزینه با مهم‌ترین معیار مخاطب",
  troubleshooting: "یک بررسی کم‌خطر با توضیح زمان توقف و مراجعه به متخصص",
  reference: "به‌کارگیری یک معیار در موقعیت واقعی",
  service:
    "بررسی تناسب خدمت با نیاز و استفاده از راه ارتباطی تأییدشده در صورت وجود",
  product: "تطبیق مشخصات تأییدشدهٔ محصول با نیاز پیش از خرید",
};

function terms(value: string) {
  return new Set(
    normalizeTopicText(value)
      .split(/\s+/)
      .filter(
        (t) =>
          t.length >= 2 &&
          ![
            "که",
            "با",
            "از",
            "در",
            "به",
            "را",
            "برای",
            "یا",
            "این",
            "است",
            "چیست",
            "چگونه",
            "the",
            "of",
            "and",
            "to",
            "for",
          ].includes(t),
      ),
  );
}

// Count independent domains, never repeated headings or subdomains as extra votes.
export function planArticle(
  keyword: string,
  profile: WritingProfile,
  references: Source[],
  rows: Query[],
) {
  const subject = terms(keyword);
  const votes = new Map<string, Set<string>>();
  const topics = new Map<string, Set<string>>();
  function vote(map: Map<string, Set<string>>, label: string, domain: string) {
    const domains = map.get(label) ?? new Set<string>();
    domains.add(domain);
    map.set(label, domains);
  }
  for (const { url, structure } of references) {
    if (!structure) continue;
    const host = new URL(url).hostname;
    const domain = getDomain(host, { allowPrivateDomains: true }) ?? host;
    for (const format of structure.formats) vote(votes, format, domain);
    for (const heading of structure.headings)
      for (const term of terms(heading))
        if (!subject.has(term) && term.length >= 3) vote(topics, term, domain);
  }
  const recurring = (map: Map<string, Set<string>>) =>
    [...map]
      .filter(([, domains]) => domains.size >= 2)
      .sort((a, b) => b[1].size - a[1].size)
      .slice(0, 3)
      .map(([label]) => label);

  // Compare queries within the same project and topic. Clicks are signals of
  // observed interest, not evidence that a specific writing style worked.
  const totals = new Map<string, { impressions: number; clicks: number }>();
  for (const row of rows) {
    const query = normalizeTopicText(row.keys?.[0] ?? "");
    const words = terms(query);
    if (
      !query ||
      query === normalizeTopicText(keyword) ||
      row.impressions <= 0 ||
      ![...subject].some((term) => words.has(term))
    )
      continue;
    const item = totals.get(query) ?? { impressions: 0, clicks: 0 };
    item.impressions += row.impressions;
    item.clicks += row.clicks;
    totals.set(query, item);
  }
  const queries = [...totals]
    .map(([query, counts]) => {
      const words = terms(query);
      const relevance =
        [...subject].filter((term) => words.has(term)).length / subject.size;
      return { query, ...counts, relevance };
    })
    .filter((q) => q.relevance >= 0.5);
  const interest = queries
    .filter((q) => q.clicks > 0)
    .sort((a, b) => b.clicks * b.relevance - a.clicks * a.relevance)[0];
  const opportunity = queries
    .filter((q) => q !== interest && q.impressions >= 20)
    .sort(
      (a, b) =>
        (b.impressions - b.clicks) * b.relevance -
        (a.impressions - a.clicks) * a.relevance,
    )[0];
  return {
    formats: recurring(votes),
    topics: recurring(topics),
    interest: interest?.query.slice(0, 80),
    opportunity: opportunity?.query.slice(0, 80),
    action: nextAction[profile],
  };
}
