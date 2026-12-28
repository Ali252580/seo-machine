import { asAppError } from "@/server/lib/errors";
import type { AutomaticSkill } from "@/shared/automaticSkills";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { searchArticleSources } from "@/server/features/content/searchArticleSources";
import { readPages } from "@/server/lib/scrape";
import { gscSiteMatchesProjectDomain } from "@/server/features/gsc/gscProjectSite";
import type { BillingCustomerContext } from "@/server/billing/subscription";

export const initialTool: Partial<Record<AutomaticSkill, string>> = {
  "seo-coach": "compare_search_console_pages",
  "seo-audit": "get_audit_issues",
  "link-prospecting": "map_links",
  "local-seo": "read_pages",
};
export const reviewInstructions: Partial<Record<AutomaticSkill, string>> = {
  "competitive-landscape":
    "Identify only evidence-backed competing businesses. Exclude listing portals, media, marketplaces, affiliates, and content directories. Label search discoveries as candidates, separate from registered domains. Web citations do not establish Google ranking. Prefer supplied results to duplicate paid requests.",
  "competitor-analysis":
    "Compare the sampled registered competitors against this project. At most three were sampled. Separate inaccessible sites. Compare actual services, content and gaps. Do not query the project domain in place of a rival or infer traffic.",
  "seo-audit":
    "Use saved audit results and inspect representative pages if absent. Label observations from a sample separately from crawl-wide metrics.",
  "seo-coach":
    "Use compare_search_console_pages or get_search_console_performance first. Give one evidence-backed priority. Never treat missing data as zero.",
  "keyword-clustering":
    "Use the supplied verified Search Console query/page pairs and saved keywords. Propose at least one intent group and its actual landing URL when pairs exist, even with few saved terms. No further permission is needed to analyze these rows. Check list_content_clusters for existing targets. Never claim these suggestions have been saved.",
  "link-prospecting":
    "Use backlink evidence for the site and registered competitors. Distinguish verified referring pages from outreach ideas. No messages.",
  "local-seo":
    "Only use a verified project service area. Resolve location with search_serp_locations when necessary. Do not assume the country is the target city.",
};
type Options = {
  name: AutomaticSkill;
  owner: { domain: string | null; locationCode: number; languageCode: string };
  competitors: { domain: string }[];
  customer: BillingCustomerContext;
  used: string[];
  failures: Set<string>;
  beforeCall: () => Promise<void>;
};
export async function reviewEvidence({
  name,
  owner,
  competitors,
  customer,
  used,
  failures,
  beforeCall,
}: Options) {
  if (name !== "competitive-landscape" && name !== "competitor-analysis")
    return null;
  const domain = owner.domain;
  if (!domain) return { missing: "project domain" };
  const rivals = competitors
    .map((c) => c.domain)
    .filter((d) => !gscSiteMatchesProjectDomain(d, domain));
  if (name === "competitor-analysis" && !rivals.length)
    return { missing: "registered competitor" };
  await beforeCall();
  used.push("read_pages");
  const targets = [domain, ...rivals.slice(0, 3)];
  const pages = await Promise.all(
    targets.map(async (host) => {
      const page = (
        await readPages(["https://" + host], 1, { articleBody: true }).catch(
          () => null,
        )
      )?.pages[0];
      if (!page || !gscSiteMatchesProjectDomain(page.url, host)) {
        failures.add("read_pages");
        return { host, unavailable: true };
      }
      return {
        host,
        url: page.url,
        title: page.title,
        excerpt: page.text.slice(0, 1700),
      };
    }),
  );
  const key = await getOptionalEnvValue("OPENAI_API_KEY");
  const home = pages[0];
  if (name !== "competitive-landscape" || !key || !home.title) return { pages };
  await beforeCall();
  used.push("web_search");
  try {
    const sources = await searchArticleSources(
      key,
      domain + " " + home.title.slice(0, 140),
      owner,
      customer,
      { rivals: rivals.slice(0, 4), competitorDiscovery: true },
    );
    const seen = new Set<string>();
    const candidates = sources
      .filter((s) => {
        const host = new URL(s.url).hostname
          .toLowerCase()
          .replace(/^www\./, "");
        if (
          seen.has(host) ||
          gscSiteMatchesProjectDomain(s.url, domain) ||
          rivals.some((d) => gscSiteMatchesProjectDomain(s.url, d)) ||
          /(^|\.)(youtube\.com|youtu\.be|instagram\.com|aparat\.com|facebook\.com|linkedin\.com|pinterest\.com|blogfa\.com|agahisara\.com|mbartar\.ir|wikipedia\.org)$/.test(
            host,
          )
        )
          return false;
        seen.add(host);
        return true;
      })
      .slice(0, 10);
    if (!candidates.length) failures.add("web_search");
    return { pages, candidates };
  } catch {
    failures.add("web_search");
    return { pages, discoveryUnavailable: true };
  }
}

export function missingReviewReport(missing: string) {
  return {
    status: "needs_input" as const,
    report:
      missing === "project domain"
        ? "ابتدا دامنهٔ پروژه را ثبت کنید."
        : "هنوز رقیبی برای تحلیل ثبت نشده است. ابتدا بررسی رقبای بازار را اجرا کنید.",
  };
}

export function failedReviewReport(error: unknown) {
  return {
    status: "error",
    report:
      asAppError(error)?.code === "INSUFFICIENT_CREDITS"
        ? "اعتبار سازمان برای تکمیل بررسی کافی نبود. پیش از تکرار، موجودی کیف پول را بررسی کنید."
        : "این مرحله تکمیل نشد. تنظیمات سرویس، اعتبار حساب و دسترسی به داده‌ها را بررسی کنید. فراخوانی‌های انجام‌شده ممکن است هزینه داشته باشند؛ نتیجهٔ معتبر تازه‌ای ثبت نشده است.",
  } as const;
}
