import { storedField } from "../storedFields";
import { AuditRepository } from "@/server/features/audit/repositories/AuditRepository";
import {
  getIssueDescriptor,
  ISSUE_SEVERITY_ORDER,
  type IssueSeverity,
} from "@/shared/audit-issues";
import { auditIssueCopy } from "@/shared/auditIssueCopy";
import type { SkillRun } from "@/shared/automaticSkills";
import { readSetupPage } from "@/server/lib/scrape";
import { gscSiteMatchesProjectDomain } from "@/server/features/gsc/gscProjectSite";
import { pageKey } from "./setupPages";
import { sort } from "remeda";

const count = (n: number) => n.toLocaleString("fa");
const labels = { critical: "بحرانی", warning: "هشدار", info: "نکته" };
type Report = Pick<
  SkillRun,
  "status" | "report" | "auditId" | "diagnostics" | "observedAt"
>;

async function sample(urls: string[], domain: string) {
  const { analyzeHtml } = await import("@/server/lib/audit/page-analyzer");
  const diagnostics = [];
  const lines = [];
  for (const url of urls) {
    let summary = "";
    const { trace } = await readSetupPage(url, domain, (html, finalUrl) => {
      const page = analyzeHtml(html, finalUrl, 200, 0);
      summary = [
        page.title?.trim() ? "عنوان دارد" : "عنوان ندارد",
        page.metaDescription.trim() ? "توضیحات متا دارد" : "توضیحات متا ندارد",
        count(page.h1s.length) + " تیتر H1",
      ].join("، ");
    });
    diagnostics.push(trace);
    if (summary && pageKey(trace.finalUrl, domain))
      lines.push("- " + summary + " · " + new URL(trace.finalUrl).href);
  }
  return { diagnostics, lines };
}

export async function runTechnicalReview(
  projectId: string,
  domain: string | null,
  used: string[],
): Promise<Report> {
  if (!domain)
    return { status: "needs_input", report: "ابتدا دامنهٔ پروژه را ثبت کنید." };
  used.push("get_audit_status");
  const audit = await AuditRepository.getLatestAuditForProject(projectId);
  if (!audit || !gscSiteMatchesProjectDomain(audit.startUrl, domain))
    return {
      status: "needs_input",
      report:
        "برای دامنهٔ فعلی خزش قابل استفاده پیدا نشد. در ممیزی سایت، خزش را شروع کنید و پس از پایان دوباره بررسی کنید.",
    };
  const auditId = audit.id;
  if (audit.status === "running")
    return {
      auditId,
      status: "needs_input",
      report: "خزش هنوز در حال اجراست. پس از پایان آن دوباره بررسی کنید.",
    };
  used.push("get_audit_issues", "get_audit_pages");
  const [issues, pages] = await Promise.all([
    AuditRepository.getIssuesForAudit(auditId, {}),
    AuditRepository.getPagesForAudit(auditId),
  ]);
  if (!pages.length)
    return {
      auditId,
      status: "partial",
      report:
        "از آخرین خزش صفحه‌ای ذخیره نشده است. وضعیت دسترسی خزنده را بررسی و خزش را تکرار کنید.",
    };
  const groups = new Map<
    string,
    {
      type: string;
      severity: IssueSeverity;
      urls: Set<string>;
      total: number;
      affected: Set<string>;
      images: number | null;
    }
  >();
  for (const row of issues) {
    const type = row.issueType;
    const group = groups.get(type) ?? {
      type,
      severity: getIssueDescriptor(type)?.severity ?? row.severity,
      urls: new Set<string>(),
      total: 0,
      affected: new Set<string>(),
      images: 0,
    };
    group.total++;
    if (
      type === "images-missing-alt" &&
      group.images !== null &&
      !group.affected.has(row.pageUrl)
    ) {
      try {
        const amount = storedField(row.detailsJson, "imagesMissingAlt");
        group.images =
          typeof amount === "number" &&
          Number.isSafeInteger(amount) &&
          amount > 0
            ? group.images + Number(amount)
            : null;
      } catch {
        group.images = null;
      }
    }
    group.affected.add(row.pageUrl);
    if (pageKey(row.pageUrl, domain)) group.urls.add(new URL(row.pageUrl).href);
    groups.set(type, group);
  }
  const ordered = sort(
    [...groups.values()],
    (a, b) =>
      ISSUE_SEVERITY_ORDER[a.severity] - ISSUE_SEVERITY_ORDER[b.severity] ||
      b.total - a.total ||
      a.type.localeCompare(b.type),
  );
  const readable = pages.filter(
    (p) =>
      p.fetchClass === "ok" &&
      p.statusCode !== null &&
      p.statusCode >= 200 &&
      p.statusCode < 300,
  );
  const available = new Set(
    readable.map((p) => pageKey(p.url, domain)).filter(Boolean),
  );
  const targets = new Map<string, string>();
  for (const url of [
    ...ordered.map((g) => g.urls.values().next().value),
    audit.startUrl,
    ...readable.map((p) => p.url),
  ]) {
    if (!url) continue;
    const key = pageKey(url, domain);
    if (key && available.has(key) && !targets.has(key)) targets.set(key, url);
    if (targets.size === 3) break;
  }
  if (targets.size) used.push("read_pages");
  const { lines, diagnostics } = targets.size
    ? await sample([...targets.values()], domain)
    : { lines: [], diagnostics: [] };
  const incomplete = [];
  if (audit.status !== "completed" || groups.has("crawl-rate-limited"))
    incomplete.push("خزش پیش از پایان متوقف شد.");
  if (pages.length !== audit.pagesCrawled)
    incomplete.push("تعداد صفحات ذخیره‌شده با شمارندهٔ خزش تطابق ندارد.");
  if (!readable.length)
    incomplete.push("هیچ صفحه‌ای با پاسخ موفق ثبت نشده است.");
  if (!lines.length)
    incomplete.push(
      "نمونهٔ زنده قابل بررسی نبود. دسترسی به صفحات را بررسی کنید.",
    );
  const date = new Date(audit.startedAt).toLocaleDateString("fa-IR", {
    timeZone: "Asia/Tehran",
  });
  const report = [
    (Date.now() - Date.parse(audit.startedAt) > 14 * 86400000
      ? "**خزش قدیمی · "
      : "**خزش ") +
      date +
      "** · " +
      count(pages.length) +
      " صفحه، " +
      count(readable.length) +
      " پاسخ موفق و " +
      count(issues.length) +
      " مورد در " +
      count(groups.size) +
      " دسته.",
    ...incomplete,
    "**نمونهٔ زنده** · " +
      new Date().toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran" }) +
      " · " +
      count(lines.length) +
      " از " +
      count(targets.size) +
      " صفحه. این نمونه فقط وضعیت فعلی همین صفحات را نشان می‌دهد.",
    lines.join("\n"),
    lines.length < targets.size
      ? "برای علت دریافت ناموفق، جزئیات دریافت صفحات را ببینید."
      : "",
    issues.length
      ? "**اولویت‌های خزش به ترتیب شدت** · پیش از تغییر، وضعیت فعلی صفحه را با نمونهٔ زنده مقایسه کنید."
      : "در این خزش موردی ثبت نشده است. برای به‌روزرسانی داده‌ها خزش تازه‌ای اجرا کنید.",
    ...ordered
      .slice(0, 10)
      .map(({ type, severity, total, urls, affected, images }) => {
        const [title, fix] = auditIssueCopy(type);
        const example = urls.values().next().value;
        return (
          "**" +
          labels[severity] +
          " · " +
          title +
          "** (" +
          count(total) +
          " مورد در " +
          count(affected.size) +
          " صفحه" +
          (type === "images-missing-alt"
            ? " · تعداد رخداد تصویر بدون alt " +
              (images === null ? "ناموجود" : count(images))
            : "") +
          ")\n\n" +
          fix +
          (example ? "\n\n" + example : "")
        );
      }),
  ]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 12000);
  return {
    auditId,
    observedAt: audit.startedAt,
    diagnostics,
    report,
    status: incomplete.length ? "partial" : "reviewed",
  };
}
