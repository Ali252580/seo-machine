import { parseDocument, DomUtils } from "htmlparser2";
import { record, verify, matches, type Fix } from "@/shared/seoFix";
import { readPages } from "@/server/lib/scrape";
import { dayOffset, googleDay } from "../gsc/searchSignals";
import { GscService } from "../gsc/services/GscService";
import { gscSiteMatchesProjectDomain } from "../gsc/gscProjectSite";

export function headTitles(html: string) {
  const head = DomUtils.findOne(
    (tag) => tag.name === "head",
    parseDocument(html).children,
  );
  return head
    ? head.children
        .filter((tag) => "name" in tag && tag.name === "title")
        .map((tag) => DomUtils.textContent(tag).trim())
    : undefined;
}
export async function inspectFix(page: string) {
  let titles: string[] | undefined;
  const source = (
    await readPages([page], 1, {
      articleBody: true,
      sameSiteOnly: true,
      inspectHtml(html) {
        titles = headTitles(html);
      },
    })
  ).pages[0];
  return source ? { ...source, titles } : undefined;
}
export function periods(verified: string, days: number) {
  const day = googleDay(new Date(verified));
  return {
    start: dayOffset(day, -days),
    beforeEnd: dayOffset(day, -1),
    afterStart: dayOffset(day, 1),
    end: dayOffset(day, days),
  };
}
export function nextCheck(fix: Fix, now: Date) {
  const tomorrow = new Date(now.getTime() + 86400000).toISOString();
  if (fix.state === "draft") return tomorrow;
  if (fix.state !== "tracking" || !fix.verified) return null;
  const { end } = periods(fix.verified, [7, 14, 30][fix.results.length]);
  const due = dayOffset(end, 4) + "T08:00:00.000Z";
  return due > tomorrow ? due : tomorrow;
}
export async function checkFix(
  projectId: string,
  fix: Fix,
  domain: string,
  now: Date,
): Promise<Fix> {
  if (fix.state === "draft")
    return verify(fix, await inspectFix(fix.page), now.toISOString());
  if (fix.state !== "tracking" || !fix.verified)
    throw new Error("پیگیری فعال نیست.");
  const days = [7, 14, 30][fix.results.length];
  const range = periods(fix.verified, days);
  if (googleDay(now) < dayOffset(range.end, 4))
    return { ...fix, note: "در انتظار تکمیل بازهٔ سرچ کنسول" };
  if (!matches(fix, await inspectFix(fix.page), true))
    return {
      ...fix,
      note: "اصلاح در صفحه قابل تأیید نیست. بررسی مجدد لازم است.",
    };
  const query = (startDate: string, endDate: string) =>
    GscService.getPerformance({
      projectId,
      startDate,
      endDate,
      type: "web",
      dataState: "final",
      dimensions: ["page"],
      filters: [
        { dimension: "page", operator: "equals", expression: fix.page },
      ],
      rowLimit: 1,
    });
  const [before, after] = await Promise.all([
    query(range.start, range.beforeEnd),
    query(range.afterStart, range.end),
  ]);
  if (
    !gscSiteMatchesProjectDomain(before.siteUrl, domain) ||
    before.siteUrl !== after.siteUrl ||
    (fix.site && fix.site !== before.siteUrl)
  )
    return { ...fix, note: "اتصال سرچ کنسول با سایت این گزارش یکسان نیست." };
  const a = before.rows[0],
    b = after.rows[0];
  if (!a || !b)
    return {
      ...fix,
      note: "برای مقایسهٔ این صفحه در هر دو بازه دادهٔ کافی وجود ندارد.",
    };
  return record(fix, { days, before: a, after: b }, before.siteUrl);
}
