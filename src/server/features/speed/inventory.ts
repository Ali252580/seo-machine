import { sort } from "remeda";
import { and, eq, desc, asc } from "drizzle-orm";
import { db } from "@/db";
import {
  auditPages,
  projectKeyPages,
  audits,
  auditLighthouseResults as labs,
} from "@/db/schema";
import { detectUrlTemplate } from "@/server/lib/audit/url-utils";
import { readStoredLighthousePayload } from "@/server/lib/lighthousePayload";
import { digest } from "../sam/auditValidity";
import { resolveDateRange } from "../gsc/searchAnalytics";
import { projectSearch } from "../content/pillarSearchConsole";
import { type Scope, type Control, quota, type Caps } from "./storage";
import { publicPage, extract } from "./evidence";
import { type Page, type Lab, type Device } from "@/shared/speed/model";
export function pageFor(
  s: Scope,
  raw: string,
  source: Page["source"],
  audit?: string,
): Page | null {
  const url = publicPage(raw, s.domain);
  if (!url) return null;
  const path = new URL(url).pathname;
  const shape = detectUrlTemplate(path);
  // A repeated slug alone does not prove a shared page template.
  const template =
    /\/(?:product|products|category|blog|post|posts)\/:(?:id|uuid|slug)\/?$/i.test(
      shape,
    )
      ? shape
      : undefined;
  return { id: digest([s.id, url]), url, source, audit, template };
}
export async function catalog(s: Scope, state: Control) {
  const [keys, [audit]] = await Promise.all([
    db
      .select({ url: projectKeyPages.url })
      .from(projectKeyPages)
      .where(eq(projectKeyPages.projectId, s.id))
      .orderBy(asc(projectKeyPages.url)),
    db
      .select({ id: audits.id, at: audits.startedAt })
      .from(audits)
      .where(and(eq(audits.projectId, s.id), eq(audits.status, "completed")))
      .orderBy(desc(audits.startedAt))
      .limit(1),
  ]);
  const pages = new Map<string, Page>();
  const add = (p: Page | null) => {
    if (p)
      pages.set(p.id, {
        ...pages.get(p.id),
        ...p,
        audit: p.audit ?? pages.get(p.id)?.audit,
      });
  };
  if (s.domain)
    try {
      add(
        pageFor(
          s,
          new URL(s.domain.includes("://") ? s.domain : "https://" + s.domain)
            .origin + "/",
          "home",
        ),
      );
    } catch {
      /* invalid project domain */
    }
  const scanned = audit
    ? await db
        .select({
          url: auditPages.url,
          status: auditPages.statusCode,
          redirect: auditPages.redirectUrl,
          robots: auditPages.robotsMeta,
        })
        .from(auditPages)
        .where(eq(auditPages.auditId, audit.id))
        .orderBy(asc(auditPages.url))
    : [];
  const denied = new Set<string>();
  for (const r of scanned) {
    const p = pageFor(s, r.url, "audit", audit.id);
    if (!p) continue;
    if (r.status !== 200 || r.redirect || /noindex|none/i.test(r.robots ?? ""))
      denied.add(p.id);
    else add(p);
  }
  for (const k of keys) add(pageFor(s, k.url, "key"));
  for (const p of state.preview) {
    const q = pageFor(s, p.url, "gsc");
    if (!q || q.id !== p.id) continue;
    add({
      ...q,
      source: pages.get(q.id)?.source ?? "gsc",
      clicks: p.clicks,
      impressions: p.impressions,
    });
  }
  const fromAudit = audit
    ? await db
        .select({
          url: auditPages.url,
          device: labs.strategy,
          score: labs.performanceScore,
          lcp: labs.lcpMs,
          cls: labs.cls,
          key: labs.r2Key,
          error: labs.errorMessage,
        })
        .from(labs)
        .innerJoin(auditPages, eq(labs.pageId, auditPages.id))
        .where(
          and(eq(labs.auditId, audit.id), eq(auditPages.auditId, audit.id)),
        )
    : [];
  const stored = new Map<string, { lab: Lab; key: string | null }>();
  for (const r of fromAudit) {
    const p = pageFor(s, r.url, "audit", audit.id);
    if (
      !p ||
      !pages.has(p.id) ||
      denied.has(p.id) ||
      r.error ||
      r.score === null ||
      r.score < 0 ||
      r.score > 100
    )
      continue;
    stored.set(p.id + ":" + r.device, {
      key: r.key,
      lab: {
        url: p.url,
        engine: "audit",
        at: audit.at,
        audit: audit.id,
        device: r.device,
        score: r.score,
        version: null,
        lcp: r.lcp,
        cls: r.cls,
        fcp: null,
        tbt: null,
        si: null,
        passed: [],
        findings: [],
      },
    });
  }
  for (const id of denied) pages.delete(id);
  return {
    pages: sort(
      [...pages.values()],
      (a, b) =>
        Number(new URL(b.url).pathname === "/") -
          Number(new URL(a.url).pathname === "/") || a.url.localeCompare(b.url),
    ),
    stored,
    audit: audit?.id ?? null,
    denied,
  };
}
export async function archive(
  s: Scope,
  p: Page,
  device: Device,
  inventory: Awaited<ReturnType<typeof catalog>>,
) {
  const row = inventory.stored.get(p.id + ":" + device);
  if (!row) return null;
  const { key, lab } = row;
  if (!key || !key.startsWith("site-audit/" + s.id + "/" + lab.audit + "/"))
    return lab;
  try {
    const { getJsonFromR2 } = await import("@/server/lib/r2");
    const v = readStoredLighthousePayload(
      await getJsonFromR2(key),
    ).storedPayload;
    if (!v) return lab;
    const url = publicPage(v.metadata.finalUrl, s.domain);
    if (!url || v.metadata.strategy !== device) return null;
    const m = v.metrics;
    const next: Lab = {
      ...lab,
      url,
      version: v.metadata.lighthouseVersion,
      fcp: m.firstContentfulPaint.numericValue,
      tbt: m.totalBlockingTime.numericValue,
      si: m.speedIndex.numericValue,
    };
    const details = Object.fromEntries(
      v.issues.map((i) => [
        i.auditKey,
        {
          score: i.score,
          details: {
            items: i.items
              .filter((item) => /^https?:\/\//.test(item))
              .map((item) => ({ url: item })),
          },
        },
      ]),
    );
    return { ...next, ...extract(details, next) };
  } catch {
    return lab;
  }
}
export async function traffic(
  s: Scope,
  caps: Caps,
  now: number,
  allowed = true,
) {
  if (!s.connection || !allowed)
    return {
      pages: [],
      note: "سرچ کنسول در دسترس نیست. اولویت با صفحات انتخابی و نمونه‌های ممیزی است.",
    };
  const endDate = resolveDateRange(
    { dateRange: "last_28_days" },
    new Date(now),
  ).endDate;
  const startDate = new Date(Date.parse(endDate) - 27 * 86400000)
    .toISOString()
    .slice(0, 10);
  const source = await projectSearch(s.id, s.domain);
  const rows =
    source.status === "connected" && !(await quota(s.id, "gsc", caps))
      ? await source.fetchRows({
          startDate,
          endDate,
          dimensions: ["page"],
          rowLimit: 250,
        })
      : null;
  const pages: Page[] = [];
  for (const row of rows ?? []) {
    const p = pageFor(s, row.keys?.[0] ?? "", "gsc");
    if (p && !pages.some((x) => x.url === p.url))
      pages.push({
        ...p,
        clicks: row.clicks ?? 0,
        impressions: row.impressions ?? 0,
      });
  }
  return {
    pages,
    note: pages.length
      ? "کلیک‌های جست‌وجوی گوگل در ۲۸ روز نهایی، تا " + endDate
      : "دادهٔ معتبر سرچ کنسول در دسترس نبود. صفحات انتخابی و نمونه‌های ممیزی استفاده می‌شوند.",
  };
}
