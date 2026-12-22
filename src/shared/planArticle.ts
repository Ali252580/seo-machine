import { identity, sortBy } from "remeda";
import { getDomain } from "tldts";
import { normalizeTopicText } from "./contentClusters";
import type { WritingProfile } from "./writingProfiles";
import { offTopicComparison, definitionQuery } from "./articleFocus";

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
            "what",
            "how",
            "are",
            "this",
            "that",
            "the",
            "of",
            "and",
            "to",
            "for",
          ].includes(t),
      ),
  );
}

function vote(map: Map<string, Set<string>>, label: string, domain: string) {
  const domains = map.get(label) ?? new Set<string>();
  domains.add(domain);
  map.set(label, domains);
}
const recurring = (map: Map<string, Set<string>>) =>
  sortBy(
    [...map].filter(([, domains]) => domains.size >= 2),
    (entry) => -entry[1].size,
  )
    .slice(0, 3)
    .map(([label]) => label);
const score = (q: { impressions: number; clicks: number; relevance: number }) =>
  (q.impressions - q.clicks) * q.relevance;
// Count independent domains, never repeated headings or subdomains as extra votes.
export function planArticle(
  keyword: string,
  profile: WritingProfile,
  references: Source[],
  rows: Query[],
  focus:
    | readonly string[]
    | { synonyms: readonly string[]; sharedSections: string[] } = [],
) {
  const synonyms = "synonyms" in focus ? focus.synonyms : focus;
  const sharedSections =
    "sharedSections" in focus ? focus.sharedSections : undefined;
  const subject = terms(keyword);
  const subjectVariants = terms([keyword, ...synonyms].join(" "));
  const relevant = (text: string) =>
    !offTopicComparison(keyword, text, synonyms, profile === "comparison");
  const headingDomains = new Set<string>();
  const votes = new Map<string, Set<string>>();
  const topics = new Map<string, Set<string>>();
  for (const { url, structure } of references) {
    if (!structure) continue;
    const host = new URL(url).hostname;
    const domain = getDomain(host, { allowPrivateDomains: true }) ?? host;
    const headings = structure.headings.filter(relevant);
    if (headings.some((h) => h.trim())) headingDomains.add(domain);
    for (const format of structure.formats.filter(relevant))
      vote(votes, format, domain);
    for (const heading of headings)
      for (const term of terms(heading))
        if (!subjectVariants.has(term) && term.length >= 3)
          vote(topics, term, domain);
  }

  // Compare queries within the same project and topic. Clicks are signals of
  // observed interest, not evidence that a specific writing style worked.
  const totals = new Map<
    string,
    {
      query: string;
      impressions: number;
      clicks: number;
      relevance: number;
      extra: string[];
    }
  >();
  for (const row of rows) {
    const query = normalizeTopicText(row.keys?.[0] ?? "");
    if (!subject.size || !query || row.impressions <= 0 || !relevant(query))
      continue;
    const words = terms(query);
    const matches = [...subject].filter((term) => words.has(term)).length;
    const extra = [...words].filter((word) => !subject.has(word));
    // A single shared word in a multi-word topic is often a different intent.
    if (
      !extra.length ||
      matches < Math.min(2, subject.size) ||
      matches / subject.size < 0.5
    )
      continue;
    // Merge spelling and word-order variants without merging distinct questions.
    const intent =
      query.match(
        /(?:^| )(چرا|چطور|چگونه|کدام|چه زمانی|چقدر|چیست)(?: |$)/,
      )?.[1] ?? "";
    const key = intent + "|" + sortBy([...words], identity()).join(" ");
    const item = totals.get(key) ?? {
      query,
      impressions: 0,
      clicks: 0,
      relevance: matches / subject.size,
      extra,
    };
    item.impressions += row.impressions;
    item.clicks += row.clicks;
    totals.set(key, item);
  }
  const queries = [...totals.values()];
  const interest = sortBy(
    queries.filter((q) => q.clicks > 0),
    (q) => -q.clicks * q.relevance,
    (q) => -q.impressions,
  )[0];
  const candidates = sortBy(
    queries.filter(
      (q) => q !== interest && q.impressions >= 20 && q.impressions > q.clicks,
    ),
    (q) => -score(q),
    (q) => -q.impressions,
  );
  const opportunity = candidates[0];
  const gap =
    headingDomains.size >= 2
      ? candidates.find((q) =>
          q.extra.some(
            (t) =>
              t.length >= 3 &&
              !topics.has(t) &&
              !["چرا", "چطور", "کدام", "چقدر", "بهترین"].includes(t),
          ),
        )
      : undefined;
  const formats = recurring(votes);
  const common = sharedSections ?? recurring(topics);
  const action =
    definitionQuery(keyword) && profile === "guide"
      ? "تشخیص کاربرد موضوع در یک موقعیت واقعی"
      : nextAction[profile];
  const summary = [
    interest &&
      `عبارت پرکلیک «${interest.query.slice(0, 80)}» با ${interest.clicks} کلیک از ${interest.impressions} نمایش`,
    opportunity &&
      `فرصت بررسی «${opportunity.query.slice(0, 80)}» با ${opportunity.impressions} نمایش و ${opportunity.clicks} کلیک`,
    formats.length ? "قالب‌های مشترک در چند سایت: " + formats.join("، ") : "",
    common.length
      ? (sharedSections
          ? "موضوعات مشترک برای بررسی: "
          : "واژه‌های مشترک تیترها: ") + common.join("، ")
      : "",
    gap &&
      `بخشی از عبارت «${gap.query.slice(0, 80)}» در تیترهای نمونهٔ ${headingDomains.size} دامنه دیده نشد. نیاز خواننده را بررسی کن و فقط با شواهد کافی پاسخ بده.`,
    "اقدام پیشنهادی: " + action,
  ].filter((line): line is string => Boolean(line));
  return {
    headingDomains: headingDomains.size,
    formats,
    topics: common,
    interest: interest?.query.slice(0, 80),
    opportunity: opportunity?.query.slice(0, 80),
    gap: gap?.query.slice(0, 80),
    action,
    summary,
  };
}
