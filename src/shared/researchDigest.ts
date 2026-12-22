import { sort } from "remeda";
import { getDomain } from "tldts";
import { offTopicComparison } from "./articleFocus";
import {
  normalizeTopicText,
  sameSitePage,
  isEditorialPage,
  clusterLinkUrlKey,
} from "./contentClusters";
import { pageTypeOf, type PageType } from "./clusterPageType";

export type ResearchReference = {
  url: string;
  title: string;
  excerpt: string;
  sections?: { heading: string; text: string }[];
};
export type ResearchPage = {
  title: string;
  url: string;
  bodyWords?: number;
  bodyKind?: string;
  pageType?: PageType;
  canonicalUrl?: string;
};
type Passage = { source: number; text: string; heading: string };
const skip = new Set(
  "این برای شده های است شود شدن شوند چیست چیه چرا باید چگونه درباره معرفی ترین آنچه کدام بهتر بهترین جزئیات راهنمای آشنایی مهم بررسی انواع فهرست نتیجه گیری نکات پرسش سوالات متداول تماس سایت نظرات دیگر ادامه مطلب مطالب مرتبط مقاله مقالات خرید فروش صفحه محصولات خدمات سوال بخش شما باشد استفاده لایه گیاهی اجرای آنچه جمله مثال بیشتر ساخت نوع فقط زیر تمام روش دارای مورد نظر یکی شود شوند there two what are types common examples resources example the how this for what with and that your from are article more resources related other learn".split(
    " ",
  ),
);
const words = (s: string) =>
  normalizeTopicText(s)
    .split(" ")
    .filter((t) => t.length >= 3 && !skip.has(t) && !/^\p{N}+$/u.test(t));
const noise =
  /(?:مقالات مرتبط|تماس با|مشاوره رایگان|مطالب مرتبط|ثبت نظر|دیدگاه|related (articles|posts)|\bcontact us\b|\bsubscribe\b|\bprivacy policy\b)/i;
// Normalize only observed words, never inject a topic from a template.
const vocabulary: Record<string, string> = {
  cost: "هزینه",
  costs: "هزینه",
  price: "قیمت",
  pricing: "قیمت",
  benefits: "مزایا",
  مزایای: "مزایا",
  insulation: "عایق",
  disadvantages: "معایب",
  معایب: "معایب",
  advantages: "مزایا",
  benefit: "مزایا",
  maintenance: "نگهداری",
  installation: "نصب",
  design: "طراحی",
  materials: "مصالح",
  components: "اجزا",
  اجزای: "اجزا",
  repair: "تعمیر",
  safety: "ایمنی",
  drainage: "زهکشی",
  زهکش: "زهکشی",
  irrigation: "آبیاری",
  waterproofing: "آب‌بندی",
  warranty: "ضمانت",
  efficiency: "بازده",
  limitations: "محدودیت",
  محدودیتهای: "محدودیت",
  risks: "خطرات",
};
const key = (t: string) =>
  Object.hasOwn(vocabulary, t)
    ? vocabulary[t]
    : t.replace(/([a-z]{4,})s$/, "$1");
const facets = new Set(Object.values(vocabulary));
function signals(s: string) {
  const terms = words(s).map(key);
  if (/(?:^| )آب بندی(?: |$)/u.test(normalizeTopicText(s)))
    terms.push("آب‌بندی");
  return new Set(terms);
}
function host(url: string) {
  const h = new URL(url).hostname;
  return getDomain(h, { allowPrivateDomains: true }) ?? h;
}

// Collapse syndicated copies as well as subdomains. A shared section is a
// coverage signal only: two writers mentioning a subject need not agree.
export function distinctReferences<T extends ResearchReference>(
  references: T[],
) {
  const domains = new Set<string>(),
    passages = new Set<string>();
  return references.filter((r) => {
    if (!isEditorialPage(r.url)) return false;
    const domain = host(r.url);
    const passage = normalizeTopicText(r.excerpt).slice(0, 200);
    if (!passage || domains.has(domain) || passages.has(passage)) return false;
    domains.add(domain);
    passages.add(passage);
    return true;
  });
}

export function researchDigest(
  keyword: string,
  refs: ResearchReference[],
  aliases: readonly string[] = [],
  translation = "",
) {
  const ignored = new Set(
    [keyword, ...aliases, translation].flatMap(words).map(key),
  );
  const votes = new Map<string, Map<string, Passage>>();
  for (const ref of distinctReferences(refs)) {
    const source = refs.indexOf(ref) + 1,
      domain = host(ref.url);
    for (const { heading, text } of ref.sections ?? []) {
      if (
        noise.test(heading) ||
        offTopicComparison(keyword, heading, aliases) ||
        text.length < 60
      )
        continue;
      const body = signals(text);
      const labels = signals(heading);
      for (const term of new Set([...labels, ...body])) {
        if (
          ignored.has(term) ||
          !(facets.has(term) || (labels.has(term) && body.has(term)))
        )
          continue;
        const sources = votes.get(term) ?? new Map<string, Passage>();
        const previous = sources.get(domain);
        if (
          !previous ||
          (!signals(previous.heading).has(term) && labels.has(term))
        )
          sources.set(domain, { source, text, heading });
        votes.set(term, sources);
      }
    }
  }
  const used = new Set<string>();
  return sort([...votes], (a, b) => b[1].size - a[1].size)
    .flatMap(([term, items]) => {
      const evidence = [...items.values()];
      if (evidence.length < 2) return [];
      const id =
        (facets.has(term) ? term : "") +
        evidence.map((p) => p.source + " " + p.heading).join("|");
      if (used.has(id)) return [];
      used.add(id);
      return [{ term, evidence }];
    })
    .slice(0, 10);
}
export type ResearchTopics = ReturnType<typeof researchDigest>;
// Use the very same passages for the outline and writing steps. Keep the
// source's opening evidence even if it has no section shared with other sites.
export function writingSources<T extends ResearchReference>(
  refs: T[],
  topics: ResearchTopics,
) {
  return refs.map((r, i) => {
    const pieces = new Set(
      topics.flatMap((t) =>
        t.evidence.filter((p) => p.source === i + 1).map((p) => p.text),
      ),
    );
    if (!pieces.size) return r;
    const intro = r.excerpt.slice(0, 260);
    return {
      ...r,
      excerpt: [
        intro,
        ...[...pieces]
          .filter((t) => !intro.includes(t.slice(0, 70)))
          .slice(0, 3)
          .map((t) => t.slice(0, 230)),
      ]
        .join("\n")
        .slice(0, 1000),
    };
  });
}

export function researchNotes(
  topics: ResearchTopics,
  refs: ResearchReference[],
) {
  return topics
    .slice(0, 4)
    .map(
      ({ term, evidence }) =>
        term +
        " (" +
        evidence
          .slice(0, 3)
          .map((p) => host(refs[p.source - 1].url))
          .join("، ") +
        ")",
    )
    .join("، ");
}

// Only route a topic to a related page whose own title explicitly covers it.
// Absence from this sample is never proof a new page should be created.
export function researchDestinations(
  domain: string,
  keyword: string,
  pages: ResearchPage[],
  topics: ResearchTopics,
) {
  const seen = new Set<string>();
  const subject = new Set(words(keyword).map(key));
  const targets = pages.filter((page) => {
    const url = page.canonicalUrl || page.url;
    const id = clusterLinkUrlKey(url);
    if (
      !id ||
      seen.has(id) ||
      !isEditorialPage(url) ||
      !sameSitePage(url, domain) ||
      !sameSitePage(page.url, domain) ||
      page.bodyKind !== "text" ||
      (page.bodyWords ?? 0) < 40 ||
      !["article", "service"].includes(pageTypeOf(page))
    )
      return false;
    const tokens = [...signals(page.title)];
    if (
      !subject.size ||
      [...subject].filter((t) => tokens.includes(t)).length <
        Math.min(2, subject.size)
    )
      return false;
    seen.add(id);
    return true;
  });
  return topics.map((t) => ({
    ...t,
    page: targets.find((p) => signals(p.title).has(t.term)),
  }));
}
