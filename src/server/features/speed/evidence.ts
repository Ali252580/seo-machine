import { compareImpact } from "@/shared/speed/diagnosis";
import { sort } from "remeda";
import { isCrawlableUrl } from "@/server/lib/audit/url-policy";
import { digest } from "../sam/auditValidity";
import {
  grade,
  type Device,
  type Rule,
  type Finding,
  type Lab,
  type Field,
} from "@/shared/speed/model";

const host = (v: URL) => v.hostname.toLowerCase().replace(/^www\./, "");
export function publicPage(raw: string, domain: string) {
  try {
    const u = new URL(raw),
      site = new URL(domain.includes("://") ? domain : "https://" + domain);

    if (
      host(u) !== host(site) ||
      !safe(u) ||
      raw.length > 2048 ||
      u.search ||
      u.hash ||
      !u.hostname.includes(".") ||
      /\.(?:localhost|internal|local|lan|home|invalid|onion)\.?$/i.test(
        u.hostname,
      ) ||
      /^[\d.:]+$/.test(u.hostname) ||
      u.hostname.includes("[")
    )
      return null;
    return u.href;
  } catch {
    return null;
  }
}
function safe(u: URL) {
  const path = decodeURIComponent(u.pathname);
  return (
    isCrawlableUrl(u.href) &&
    !u.port &&
    !u.username &&
    !u.password &&
    !Array.from(path).some((c) => c.charCodeAt(0) < 32) &&
    !/[<>\\@?#]|(?:^|[/.=;_-])(?:token|session|auth|key|nonce|secret|reset|login|logout|admin|wp-admin|wp-login|password|private|preview|checkout|cart|account|bearer|api|signed|signature|jwt|oauth)(?:$|[/.=;_-])|[A-Za-z0-9_]{48,}|%[0-9a-f]{2}/i.test(
      path,
    )
  );
}
function resource(value: unknown, url: string) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    /^(?:data|blob|javascript):/i.test(value)
  )
    return null;
  try {
    const u = new URL(value, url);
    if (!safe(u) || u.pathname.length > 650) return null;
    return (u.origin === new URL(url).origin ? "" : u.origin) + u.pathname;
  } catch {
    return null;
  }
}
type Json = Record<string, unknown>;
export const obj = (v: unknown): Json =>
  typeof v === "object" && v !== null && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v))
    : {};
const num = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null;
const str = (v: unknown) => (typeof v === "string" ? v : "");
function nodes(v: unknown, depth = 0): Json[] {
  if (!v || typeof v !== "object" || depth > 5) return [];
  if (Array.isArray(v))
    return v.slice(0, 80).flatMap((x) => nodes(x, depth + 1));
  const o = obj(v);
  if (
    o.passed === true ||
    o.score === 1 ||
    (o.value === true && o.type === "checklist-item")
  )
    return [];
  return [o, ...Object.values(o).flatMap((x) => nodes(x, depth + 1))];
}
const aliases: Record<Rule, string[]> = {
  lazy: ["lcp-discovery-insight", "lcp-lazy-loaded"],
  image: [
    "image-delivery-insight",
    "uses-optimized-images",
    "uses-responsive-images",
    "modern-image-formats",
  ],
  blocking: ["render-blocking-insight", "render-blocking-resources"],
  js: ["unused-javascript"],
  shift: ["cls-culprits-insight", "layout-shifts"],
  cache: ["use-cache-insight", "uses-long-cache-ttl"],
};
const attr = (row: Json, name: string) =>
  str(row.snippet ?? obj(row.node).snippet).match(
    new RegExp("\\b" + name + "\\s*=\\s*['\"]([^'\"]+)['\"]", "i"),
  )?.[1];
function selector(row: Json) {
  const s = str(row.selector ?? obj(row.node).selector);
  return /^[a-z0-9#.> _():-]{1,150}$/i.test(s) && !/[A-Za-z0-9_-]{34,}/.test(s)
    ? s
    : null;
}
function item(rule: Rule, row: Json, url: string, lazy: boolean) {
  const file = resource(
    row.url ?? row.requestUrl ?? row.src ?? attr(row, "src"),
    url,
  );
  const bytes = num(
    row.wastedBytes ?? row.estimatedSavingsBytes ?? row.savingsBytes,
  );
  const ms = num(row.wastedMs ?? row.estimatedSavingsMs);
  if (rule === "shift") {
    const element = selector(row);
    return element && row.score !== 0 && row.contribution !== 0
      ? {
          resource: element,
          proof: "عنصر جابه‌جاشده در گزارش چیدمان",
          bytes: null,
          ms: null,
        }
      : null;
  }
  if (!file) return null;
  const base = { resource: file, bytes, ms };
  if (rule === "lazy")
    return lazy || row.loading === "lazy" || attr(row, "loading") === "lazy"
      ? { ...base, proof: "تصویر LCP با loading=lazy شناسایی شد" }
      : null;
  if (rule === "image" || rule === "js")
    return bytes && bytes > 0
      ? {
          ...base,
          proof:
            rule === "image"
              ? "کاهش حجم تصویر در گزارش ثبت شده"
              : "بایت‌های استفاده‌نشده در فایل جاوااسکریپت",
        }
      : null;
  if (rule === "blocking")
    return row.blocking === false || ms === 0
      ? null
      : { ...base, proof: "این منبع در مسیر مسدودکنندهٔ نمایش گزارش شده است" };
  const ttl = num(row.cacheLifetimeMs ?? row.cacheLifetime ?? row.ttlMs);
  return ttl !== null &&
    ttl < 31536000000 &&
    /\.(?:woff2?|js|css|avif|webp|png|jpe?g|svg|gif|ico)$/i.test(file)
    ? {
        ...base,
        proof:
          "زمان کش گزارش‌شده " +
          (ttl / 1000).toLocaleString("fa-IR") +
          " ثانیه",
      }
    : null;
}
export function extract(audits: Json, lab: Lab) {
  const found = new Map<string, Finding>();
  const passed: Rule[] = [];
  for (const rule of [
    "lazy",
    "image",
    "blocking",
    "js",
    "shift",
    "cache",
  ] as const) {
    const keys = aliases[rule].filter((k) => k in audits);
    if (
      keys.length &&
      keys.every(
        (k) =>
          obj(audits[k]).score === 1 &&
          !["notApplicable", "error", "manual", "informative"].includes(
            str(obj(audits[k]).scoreDisplayMode),
          ),
      )
    )
      passed.push(rule);
    for (const auditKey of keys) {
      const a = obj(audits[auditKey]),
        score = num(a.score);
      if (
        score === null ||
        score >= 1 ||
        ["error", "notApplicable", "manual", "informative"].includes(
          str(a.scoreDisplayMode),
        )
      )
        continue;
      const rows = nodes(obj(a.details).items);
      const lazy = rows.some(
        (r) =>
          obj(r.eagerlyLoaded).value === false ||
          obj(r.lazyLoad).value === false ||
          obj(r.lcpNotLazyLoaded).value === false,
      );
      for (const row of rows) {
        const data = item(rule, row, lab.url, lazy);
        if (!data) continue;
        const id = digest([rule, data.resource]);
        const poor =
          rule === "shift"
            ? grade(lab.cls, "cls") === "ضعیف"
            : rule === "js"
              ? (lab.tbt ?? 0) > 600
              : rule !== "cache" &&
                (grade(lab.lcp, "lcp") === "ضعیف" ||
                  (rule === "blocking" && (lab.fcp ?? 0) > 3000));
        if (!found.has(id))
          found.set(id, {
            ...data,
            id,
            auditKey,
            rule,
            priority: poor ? 2 : 1,
          });
      }
    }
  }
  return {
    passed,
    findings: sort(
      [...found.values()],
      (a, b) => b.priority - a.priority || compareImpact(a, b),
    ).slice(0, 40),
  };
}
export function parseLab(
  body: unknown,
  domain: string,
  device: Device,
): Lab | null {
  const r = obj(obj(body).lighthouseResult),
    score = num(obj(obj(r.categories).performance).score);
  const url = publicPage(str(r.finalDisplayedUrl || r.finalUrl), domain);
  if (
    r.runtimeError ||
    score === null ||
    score > 1 ||
    !url ||
    !Number.isFinite(Date.parse(str(r.fetchTime))) ||
    (r.finalUrl && !publicPage(str(r.finalUrl), domain))
  )
    return null;
  const form = obj(r.configSettings).formFactor;
  if (form && form !== device) return null;
  const a = obj(r.audits);
  const read = (key: string) => num(obj(a[key]).numericValue);
  const version = str(r.lighthouseVersion);
  const lab: Lab = {
    engine: "psi",
    url,
    at: new Date(str(r.fetchTime)).toISOString(),
    device,
    version: /^\d+(?:\.\d+){0,3}$/.test(version) ? version : null,
    score: Math.round(100 * score),
    lcp: read("largest-contentful-paint"),
    cls: read("cumulative-layout-shift"),
    fcp: read("first-contentful-paint"),
    tbt: read("total-blocking-time"),
    si: read("speed-index"),
    passed: [],
    findings: [],
  };
  return { ...lab, ...extract(a, lab) };
}
function date(v: unknown) {
  const d = obj(v);
  const iso = [d.year, d.month, d.day]
    .map((k) => String(k).padStart(2, "0"))
    .join("-");
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) &&
    Number.isFinite(Date.parse(iso)) &&
    new Date(iso).toISOString().startsWith(iso)
    ? iso
    : null;
}
export function parseField(
  body: unknown,
  url: string,
  device: Device,
  scope: "page" | "origin",
  at: string,
): Field | null {
  const r = obj(obj(body).record),
    k = obj(r.key),
    p = obj(r.collectionPeriod);
  const start = date(p.firstDate),
    end = date(p.lastDate);
  if (
    !start ||
    !end ||
    start > end ||
    k.formFactor !== (device === "mobile" ? "PHONE" : "DESKTOP") ||
    k[scope === "page" ? "url" : "origin"] !== url
  )
    return null;
  const read = (key: string) => obj(obj(obj(r.metrics)[key]).percentiles).p75;
  const cls = read("cumulative_layout_shift");
  const metrics = {
    lcp: num(read("largest_contentful_paint")),
    inp: num(read("interaction_to_next_paint")),
    cls: num(
      typeof cls === "string" && /^\d*\.?\d+$/.test(cls) ? Number(cls) : cls,
    ),
  };
  return Object.values(metrics).some((v) => v !== null)
    ? { ...metrics, scope, url, device, start, end, at }
    : null;
}
