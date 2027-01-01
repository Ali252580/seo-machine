import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { visibilityRecords as logs } from "@/db/schema";
import {
  evidence,
  evidenceSchema,
  type Check,
} from "@/shared/visibility/identity";
import { publicUrl, urlKey } from "./urls";
import { within, type current } from "./store";
import type { Scope } from "./scope";
import type { Snapshot, Page } from "./rules";
import { pageDrafts } from "./pageDrafts";
type Saved = NonNullable<Awaited<ReturnType<typeof current>>>;
function eligible(page: Page, url: string) {
  if (
    /^(?:hello world|sample page|سلام دنیا|برگه نمونه|صفحه نمونه|به زودی|404)(?:[!؟ ]|$)/i.test(
      page.title ?? "",
    )
  )
    return false;
  if (page.fetchClass !== "ok" || page.statusCode !== 200 || page.wordCount < 1)
    return false;
  if (/\b(noindex|none)\b/i.test([page.robotsMeta, page.xRobotsTag].join(" ")))
    return false;
  try {
    return [page.canonicalUrl, page.headerCanonicalUrl].every(
      (c) => !c || urlKey(new URL(c, url).href) === urlKey(url),
    );
  } catch {
    return false;
  }
}
// Derived on demand from the project's approved version. No CMS or network calls.
export async function projectDrafts(c: Scope, saved: Saved, s?: Snapshot) {
  if (!c.manage) return null;
  const brand = saved.profile;
  const planned = [
    "https://" + c.host + "/",
    brand.about,
    brand.contact,
    ...brand.pages.map((p) => p.url),
  ];
  const samples = new Map<string, Check>();
  for (const value of planned) {
    const url = publicUrl(value, c.host);
    if (url)
      samples.set(urlKey(url), {
        url,
        source: "audit",
        at: saved.at,
        proof: null,
      });
  }
  if (s) {
    for (const page of s.pages) {
      const url = page.url;
      const key = urlKey(url);
      if (!eligible(page, url)) {
        samples.delete(key);
        continue;
      }
      const p = s.proofs[url];
      samples.set(key, {
        url,
        source: "crawl",
        at: s.at,
        proof: p ? evidence(url, p) : null,
      });
    }
  }
  const live = await db
    .select({ payload: logs.payload, at: logs.createdAt })
    .from(logs)
    .where(
      and(
        within(c),
        eq(logs.kind, "identity"),
        eq(logs.version, saved.version),
      ),
    )
    .orderBy(desc(logs.createdAt))
    .limit(500);
  for (const event of live) {
    const parsed = evidenceSchema.safeParse(JSON.parse(event.payload));
    if (!parsed.success) continue;
    const p = parsed.data;
    const url = publicUrl(p.url, c.host);
    if (!url) continue;
    const key = urlKey(url);
    const prev = samples.get(key);
    if (prev && prev.at >= event.at) continue;
    if (s && s.at >= event.at && !prev) continue;
    samples.set(key, { url, source: "live", proof: p, at: event.at });
  }
  return pageDrafts(
    c.host,
    brand,
    Array.from(samples.values(), (r) => ({
      ...r,
      source: r.source === "audit" ? "profile" : r.source,
    })),
  );
}
