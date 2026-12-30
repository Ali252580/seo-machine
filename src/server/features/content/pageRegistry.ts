import { createHash } from "node:crypto";
import { and, eq, desc } from "drizzle-orm";
import { db } from "@/db";
import { audits, auditPages, projectKeyPages } from "@/db/schema";
import { discoveryLabels, sameSitePage } from "@/shared/contentClusters";
import { pageIdentity } from "@/shared/urlEscapes";
import { readBrain } from "./projectBrain";
import { readDiscoveredPages } from "./contentClusters";
import { savedCrawl } from "../audit/services/auditCoverage";
import { getSavedKeywords } from "@/server/features/keywords/services/research/saved-keywords";
type Row = {
  url: string;
  aliases: string[];
  title: string;
  sources: { label: string; at: string | null }[];
  gsc: boolean;
  verified: boolean;
  read: boolean;
  crawled: boolean;
  memory: string;
  version: string;
  reason: string;
};
export async function pageRegistry(projectId: string, domain: string) {
  const [stored, index, keys, [last], terms] = await Promise.all([
    readDiscoveredPages(projectId),
    readBrain(projectId, domain),
    db
      .select({ url: projectKeyPages.url })
      .from(projectKeyPages)
      .where(eq(projectKeyPages.projectId, projectId)),
    db
      .select({ id: audits.id, at: audits.startedAt, config: audits.config })
      .from(audits)
      .where(
        and(eq(audits.projectId, projectId), eq(audits.status, "completed")),
      )
      .orderBy(desc(audits.startedAt))
      .limit(1),
    getSavedKeywords({
      projectId,
      page: 1,
      pageSize: 250,
      sort: "createdAt",
      order: "desc",
    }),
  ]);
  const rows = new Map<string, Row>();
  function add(url: string, label: string, at: string | null = null) {
    const id = pageIdentity(url);
    if (!id || !sameSitePage(url, domain)) return;
    const row: Row = rows.get(id) ?? {
      url,
      title: "",
      aliases: [],
      sources: [],
      gsc: false,
      verified: false,
      read: false,
      crawled: false,
      memory: "",
      reason: "",
      version: "",
    };
    if (row.url !== url && !row.aliases.includes(url)) row.aliases.push(url);
    if (!row.sources.some((s) => s.label === label))
      row.sources.push({ label, at });
    rows.set(id, row);
    return row;
  }
  for (const p of stored) {
    const row = add(p.url, "کشف", p.observedAt);
    if (!row) continue;
    row.title = p.title;
    for (const k of p.sources ?? [])
      add(
        p.url,
        discoveryLabels[k],
        p.gsc && k === "gsc" ? p.gsc.end : p.observedAt,
      );
    row.gsc = row.gsc || !!p.gsc || !!p.sources?.includes("gsc");
    if (
      p.canonicalUrl &&
      sameSitePage(p.canonicalUrl, domain) &&
      pageIdentity(p.canonicalUrl) !== pageIdentity(p.url)
    )
      add(p.canonicalUrl, "نشانی معیار اعلام‌شده", p.observedAt);
  }
  for (const p of keys) {
    const row = add(p.url, "صفحهٔ کلیدی");
    if (row) row.verified = true;
  }
  if (last) {
    for (const url of savedCrawl(last.config)?.seen ?? [])
      add(url, "کشف در ممیزی", last.at);
    const pages = await db
      .select({
        url: auditPages.url,
        fetch: auditPages.fetchClass,
        status: auditPages.statusCode,
      })
      .from(auditPages)
      .where(eq(auditPages.auditId, last.id));
    for (const p of pages) {
      const row = add(p.url, "خزش", last.at);
      if (row) {
        row.crawled = true;
        row.read =
          p.fetch === "ok" &&
          p.status != null &&
          p.status >= 200 &&
          p.status < 300;
        if (!row.read) row.reason = "خواندن ناموفق " + (p.status ?? "");
      }
    }
  }
  const keywords = [];
  for (const d of index?.docs ?? []) {
    const at = d.indexedAt ?? index?.updated ?? "";
    const version = createHash("sha256")
      .update(d.text)
      .digest("hex")
      .slice(0, 12);
    const memory = !d.eligible
      ? "کنار گذاشته"
      : !d.vector
        ? "در انتظار"
        : Date.now() - Date.parse(at) > 30 * 86400000
          ? "قدیمی"
          : "تازه";
    if (!d.url) {
      keywords.push({ title: d.title, memory, version, at });
      continue;
    }
    const row = add(d.url, "حافظه", at);
    if (!row) continue;
    row.title ||= d.title;
    row.memory = memory;
    row.version = version;
    if (!d.eligible) row.reason ||= "نامناسب برای پیشنهاد محتوا";
  }
  return {
    pages: Array.from(rows.values()),
    keywords,
    saved: terms.totalCount,
  };
}
