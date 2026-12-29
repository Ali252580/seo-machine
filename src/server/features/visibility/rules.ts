import type { Profile } from "@/shared/visibility/profile";
import { clean } from "@/shared/visibility/profile";
import type { Proof } from "@/shared/visibility/proof";
import { policy, type Rules } from "./sample";
import { publicUrl, urlKey } from "./urls";
export type Page = {
  url: string;
  statusCode: number | null;
  fetchClass: string;
  wordCount: number;
  robotsMeta: string | null;
  xRobotsTag: string | null;
  canonicalUrl: string | null;
  headerCanonicalUrl: string | null;
  inSitemap: boolean;
  linked?: boolean;
  crawlDepth: number | null;
  title: string | null;
  h1Count: number;
  hasStructuredData: boolean;
};
const weights = [20, 15, 10, 5, 10, 10, 5, 10, 5, 10];
type State = "pass" | "fail" | "unknown" | "na";
type Finding = {
  url: string;
  rule: number;
  state: State;
  severity: "critical" | "warning" | "info";
  evidence: string;
};
export function percentage(pass: number, fail: number, unknown: number) {
  const known = pass + fail,
    total = known + unknown;
  const coverage = total ? (100 * known) / total : null;
  return {
    pass,
    fail,
    unknown,
    coverage,
    score:
      known && coverage !== null && coverage >= 70 - 1e-10
        ? Math.round((100 * pass) / known)
        : null,
  };
}
export function score(rows: Pick<Finding, "rule" | "state">[]) {
  const sums = { pass: 0, fail: 0, unknown: 0 };
  weights.forEach((w, i) => {
    const items = rows.filter((r) => r.rule === i + 1 && r.state !== "na");
    for (const r of items)
      if (r.state !== "na") sums[r.state] += w / items.length;
  });
  return percentage(sums.pass, sums.fail, sums.unknown);
}
export type Snapshot = {
  id: string;
  at: string;
  rules: Rules;
  urls: string[];
  pages: Page[];
  proofs: Record<string, Proof>;
  sitemaps: string[];
};
function canonical(url: string, value: string | null) {
  if (!value) return true;
  try {
    return urlKey(new URL(value, url).href) === urlKey(url);
  } catch {
    return false;
  }
}
function noindex(value: string, agent: string) {
  let applies = true;
  for (const part of value.toLowerCase().split(",")) {
    const pair = part.trim().split(":");
    if (
      pair.length > 1 &&
      ![
        "max-snippet",
        "max-image-preview",
        "max-video-preview",
        "unavailable_after",
      ].includes(pair[0])
    )
      applies = pair[0] === agent.toLowerCase() || pair[0] === "*";
    if (applies && /\b(noindex|none)\b/.test(part)) return true;
  }
  return false;
}
export function evaluate(s: Snapshot, p: Profile, agent: string) {
  const check = policy(s.rules);
  const rows: Finding[] = [];
  for (const url of s.urls) {
    const page = s.pages.find((i) => i.url === url),
      q = p.pages.find((i) => i.url === url),
      home = url === s.rules.origin + "/",
      identity = home || url === p.about;
    const bot = check(url, agent),
      own = check(url, "OpenSEO-Audit");
    const ok =
      page &&
      page.fetchClass === "ok" &&
      page.statusCode !== null &&
      page.statusCode >= 200 &&
      page.statusCode < 300;
    const proof = ok ? s.proofs[url] : undefined;
    function add(
      rule: number,
      value: boolean | null | undefined | "na",
      evidence: string,
      critical = false,
    ) {
      const state =
        value === "na"
          ? "na"
          : value == null
            ? "unknown"
            : value
              ? "pass"
              : "fail";
      rows.push({
        rule,
        url,
        state,
        evidence:
          state === "unknown" ? "شاهد کافی نیست · " + evidence : evidence,
        severity:
          critical && state === "fail"
            ? "critical"
            : state === "fail"
              ? "warning"
              : "info",
      });
    }
    function accessRules() {
      add(
        1,
        bot.allowed,
        "robots.txt · " +
          (bot.line > 0
            ? "خط " + bot.line
            : "HTTP " + (s.rules.status ?? "نامشخص")) +
          " · OpenSEO-Audit: " +
          (own.allowed === null ? "نامشخص" : own.allowed ? "مجاز" : "مسدود"),
        home,
      );
      add(
        2,
        own.allowed === false ? null : page ? !!ok && page.wordCount > 0 : null,
        "HTTP " +
          (page?.statusCode ?? "—") +
          " · واژه " +
          (page?.wordCount ?? "—"),
      );
    }
    function searchRules() {
      const directives =
        (page?.robotsMeta ?? "") + " " + (page?.xRobotsTag ?? "");
      add(
        3,
        ok
          ? !noindex(page.robotsMeta ?? "", agent) &&
              !noindex(page.xRobotsTag ?? "", agent)
          : null,
        /\b(noindex|none)\b/i.test(directives)
          ? "noindex / none"
          : "meta + X-Robots-Tag",
      );
      add(
        4,
        ok
          ? canonical(url, page.canonicalUrl) &&
              canonical(url, page.headerCanonicalUrl)
          : null,
        [page?.canonicalUrl, page?.headerCanonicalUrl]
          .filter(Boolean)
          .map((x) => publicUrl(x ?? "") ?? "مقصد نامعتبر")
          .join(" · ") || "بدون canonical",
      );
      add(
        5,
        page
          ? page.inSitemap || page.linked || (page.crawlDepth ?? 0) > 0
          : null,
        page?.inSitemap
          ? "sitemap"
          : page?.linked
            ? "پیوند داخلی از صفحهٔ دیگر"
            : "عمق پیوند " + (page?.crawlDepth ?? "—"),
      );
    }
    function contentRules() {
      add(6, identity ? proof?.brand : "na", "نام تأییدشده در متن قابل مشاهده");
      add(
        7,
        url === p.about || url === p.contact
          ? proof?.contact
          : home && !p.about && !p.contact
            ? null
            : "na",
        "شماره یا ایمیل عمومی",
      );
      add(
        8,
        identity
          ? proof
            ? proof.identity === "valid" && !proof.idConflict
            : ok && !page.hasStructuredData
              ? false
              : null
          : "na",
        proof?.idConflict ? "تعارض @id" : (proof?.identity ?? "Organization"),
      );
    }
    function topics() {
      const terms = clean(q?.topic ?? "")
        .split(/[^\p{L}\d]+/u)
        .filter(
          (w) =>
            w.length > 1 &&
            !["از", "به", "در", "با", "برای", "است", "که"].includes(w),
        );
      const words = clean(page?.title ?? "").split(/[^\p{L}\d]+/u);
      add(
        9,
        !q
          ? "na"
          : !ok || !terms.length
            ? null
            : !terms.some((w) => words.includes(w)) || !page.h1Count
              ? false
              : proof?.h1,
        "اشتراک موضوع و عنوان · H1 " + (page?.h1Count ?? "—"),
      );
      add(
        10,
        q?.question ? proof?.answer : "na",
        q?.question || "بدون سؤال تأییدشده",
      );
    }
    accessRules();
    searchRules();
    contentRules();
    topics();
  }
  return {
    agent,
    rows,
    ...score(rows),
    critical: rows.some((r) => r.severity === "critical"),
  };
}
