import { db } from "@/db";
import {
  adminEvents as events,
  organization,
  billingPayments as payments,
  spendHolds,
  projects as sites,
  projectContextSections as sections,
} from "@/db/schema";
import { like, and, eq, gt, sql, asc, or, lt } from "drizzle-orm";
import { walletRows, compareWallet } from "./recovery";
import { auditedChange } from "./admin-actions";
import { AppError } from "@/server/lib/errors";
import { customerHealth } from "./customer-health";
type Issue = {
  id: string;
  org: string;
  link: string;
  message: string;
  urgent: boolean;
};
export async function operationalIssues(now = new Date()) {
  const [orgs, wallets, stuck, holds, projects, actions, uncertain] =
    await Promise.all([
      db
        .select({ id: organization.id, name: organization.name })
        .from(organization),
      walletRows(),
      db
        .select({
          id: payments.id,
          org: payments.organizationId,
          status: payments.status,
        })
        .from(payments)
        .where(
          or(
            eq(payments.status, "verified"),
            and(
              eq(payments.status, "pending"),
              lt(
                payments.createdAt,
                new Date(now.getTime() - 86400000).toISOString(),
              ),
            ),
          ),
        ),
      db
        .select({ id: spendHolds.id, org: spendHolds.org })
        .from(spendHolds)
        .where(
          or(
            lt(spendHolds.expires, now.toISOString()),
            gt(
              spendHolds.expires,
              new Date(now.getTime() + 86400000).toISOString(),
            ),
          ),
        ),
      customerHealth(),
      db
        .select()
        .from(events)
        .where(eq(events.action, "alert"))
        .orderBy(asc(events.createdAt), asc(events.id)),
      db
        .select({
          project: sites.id,
          org: sites.organizationId,
          key: sections.key,
        })
        .from(sections)
        .innerJoin(sites, eq(sites.id, sections.projectId))
        .where(
          and(
            eq(sections.title, "uncertain"),
            like(sections.key, "system:automation-run:%"),
          ),
        ),
    ]);
  const names = new Map(orgs.map((o) => [o.id, o.name]));
  const balances = new Map(wallets.map((w) => [w.id, compareWallet(w)]));
  const issues: Issue[] = [];
  for (const job of uncertain)
    issues.push({
      id: "receipt:" + job.project + ":" + job.key,
      org: job.org,
      link: "admin-reconciliation",
      message:
        "هزینهٔ بیرونی خودکارسازی تأیید نشده است. پیش از تکرار، رسید سرویس را بررسی کنید.",
      urgent: true,
    });
  for (const row of stuck)
    issues.push({
      id: "payment:" + row.id,
      org: row.org,
      link: "admin-payments",
      message:
        row.status === "verified"
          ? "پرداخت تأیید شده ولی کیف پول شارژ نشده"
          : "بیش از ۲۴ ساعت از شروع پرداخت گذشته و هنوز تأیید نشده",
      urgent: row.status === "verified",
    });
  for (const o of orgs) {
    const balance = balances.get(o.id);
    if (balance?.difference === 0 && balance.balance >= 0) continue;
    issues.push({
      id: "wallet:" + o.id,
      org: o.id,
      link: "admin-reconciliation",
      message: !balance
        ? "کیف پول ثبت نشده"
        : balance.balance < 0
          ? "موجودی منفی"
          : balance.difference === null
            ? "ماندهٔ اولیه نامشخص"
            : "اختلاف موجودی با گردش",
      urgent: !!balance && balance.difference !== null,
    });
  }
  for (const h of holds)
    issues.push({
      id: "hold:" + h.id,
      org: h.org,
      link: "admin-accounts",
      message: "رزرو منقضی یا بدون مهلت معتبر",
      urgent: false,
    });
  for (const [id, h] of projects) {
    if (h.archived) continue;
    const fail = ["reconnect", "failed"].includes(h.gsc.status);
    if (!h.domain || fail)
      issues.push({
        id: "project:" + id,
        org: h.org,
        link: "admin-health",
        message:
          h.projectName +
          " · " +
          (!h.domain
            ? "راه‌اندازی پروژه ناقص است"
            : "اتصال یا دریافت سرچ کنسول نیاز به بررسی دارد"),
        urgent: false,
      });
  }
  const latest = new Map(actions.map((a) => [a.target, a]));
  return issues.map((issue) => {
    const action = latest.get(issue.id);
    const until =
      action && ["snooze", "resolved"].includes(action.result)
        ? new Date(Date.parse(action.createdAt) + 86400000).toISOString()
        : null;
    return {
      ...issue,
      name: names.get(issue.org) ?? null,
      version: action?.id ?? null,
      state: action?.result ?? "open",
      actor: action?.actor ?? null,
      until: until && until > now.toISOString() ? until : null,
    };
  });
}
export async function manageAlert(
  actor: string,
  data: { id: string; version: string | null; action: string; reason: string },
) {
  const issue = (await operationalIssues()).find((i) => i.id === data.id);
  if (!issue || issue.version !== data.version)
    throw new AppError("VALIDATION_ERROR");
  const previous = sql`(select case when coalesce((select id from admin_events where action='alert' and target=${data.id} order by created_at desc,id desc limit 1),'')=${data.version ?? ""} then ${issue.state} end)`;
  await auditedChange({
    actor,
    action: "alert",
    target: data.id,
    reason: data.reason,
    previous,
    result: data.action,
  });
}
