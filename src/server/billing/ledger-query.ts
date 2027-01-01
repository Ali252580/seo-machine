import { serviceKey, labelMatch } from "./report-feature";
import { sort } from "remeda";
import { financeBounds, type FinanceRange } from "@/shared/financeRange";

import {
  and,
  or,
  desc,
  eq,
  sql,
  gte,
  lt,
  count,
  getTableColumns,
} from "drizzle-orm";
import { db } from "@/db";
import {
  billingUsage as usage,
  billingReversals as returns,
  billingPayments as payments,
  user,
  organization,
  projects,
} from "@/db/schema";
import { usageIdentity } from "@/shared/adminActions";
type Filter = {
  range: FinanceRange;
  search: string;
  page?: number;
  asOf?: string;
};
const normalize = (text: string) =>
  text.trim().toLowerCase().replaceAll("ي", "ی").replaceAll("ك", "ک");
export async function usagePage({ range, search, page, asOf }: Filter) {
  const { from, to } = financeBounds(range);
  const term = normalize(search).replace(/[!%_]/g, "!$&");
  const identity = sql`case when ${usage.userId}='system' then 'سیستم · اجرای زمان‌بندی‌شده' else coalesce(${user.email},'حساب نامشخص یا حذف‌شده') end`;
  const haystack = sql`${usage.id}||' '||${usage.userId}||' '||${identity}||' '||${usage.organizationId}||' '||coalesce(${organization.name},'')||' '||coalesce(${usage.projectId},'')||' '||coalesce(${projects.name},'')||' '||${serviceKey()}||' '||${usage.provider}||' '||coalesce(${usage.device},'')||' '||coalesce(${projects.domain},'')`;
  const filters = and(
    gte(usage.createdAt, from),
    lt(usage.createdAt, to),
    asOf ? sql`${usage.createdAt}<=${asOf}` : undefined,
    term
      ? or(
          labelMatch(search),
          sql`lower(replace(replace(${haystack},'ي','ی'),'ك','ک')) like ${"%" + term + "%"} escape '!'`,
        )
      : undefined,
  );
  const projectMatch = and(
    eq(projects.id, usage.projectId),
    eq(projects.organizationId, usage.organizationId),
  );
  const query = db
    .select({
      ...getTableColumns(usage),
      feature: serviceKey(),
      email: user.email,
      organizationName: organization.name,
      projectName: projects.name,
    })
    .from(usage)
    .leftJoin(user, eq(user.id, usage.userId))
    .leftJoin(organization, eq(organization.id, usage.organizationId))
    .leftJoin(projects, projectMatch)
    .where(filters)
    .orderBy(desc(usage.createdAt), desc(usage.id));
  const rows = await (page === undefined
    ? query
    : query.limit(25).offset(page * 25));
  const total =
    page === undefined
      ? rows.length
      : ((
          await db
            .select({ n: count() })
            .from(usage)
            .leftJoin(user, eq(user.id, usage.userId))
            .leftJoin(organization, eq(organization.id, usage.organizationId))
            .leftJoin(projects, projectMatch)
            .where(filters)
        )[0]?.n ?? 0);
  return {
    total,
    items: rows.map(({ email, organizationName, ...r }) => ({
      ...r,
      organizationName: organizationName ?? "—",
      ...usageIdentity(r.userId, email ?? undefined),
    })),
  };
}
export async function walletHistory(args: {
  cursor?: { at: string; id: string; source: number };
  org: string;
  actor: string;
  owner: boolean;
  days: number;
  project?: string;
  service?: string;
  page?: number;
  asOf?: string;
  search?: string;
}) {
  const until = args.asOf ?? new Date().toISOString();
  const from = new Date(Date.parse(until) - args.days * 86400000).toISOString();
  const term =
    "%" + normalize(args.search ?? "").replace(/[!%_]/g, "!$&") + "%";
  const limit = args.cursor
    ? 26
    : args.page == null
      ? undefined
      : (args.page + 1) * 25 + 1;
  const cursor = args.cursor;
  const older = (
    date:
      | typeof usage.createdAt
      | typeof returns.createdAt
      | typeof payments.settledAt,
    key: typeof usage.id | typeof returns.eventId | typeof payments.id,
    source: number,
  ) =>
    cursor
      ? sql`(${date}<${cursor.at} or (${date}=${cursor.at} and (${key}<${cursor.id} or (${key}=${cursor.id} and ${source}<${cursor.source}))))`
      : undefined;
  const [refunds, debits, credits] = await Promise.all([
    args.owner && !args.project && !args.service
      ? db
          .select({
            id: returns.eventId,
            at: returns.createdAt,
            amount: returns.amountCredits,
            after: returns.balanceAfter,
          })
          .from(returns)
          .where(
            and(
              eq(returns.organizationId, args.org),
              older(returns.createdAt, returns.eventId, 2),
              gte(returns.createdAt, from),
              lt(returns.createdAt, until),
              args.search
                ? sql`lower(${returns.eventId}||' '||${returns.paymentId}||' برگشت اعتبار') like ${term} escape '!'`
                : undefined,
            ),
          )
          .orderBy(desc(returns.createdAt), desc(returns.eventId))
          .limit(limit ?? 2147483647)
      : [],
    db
      .select({
        id: usage.id,
        at: usage.createdAt,
        service: serviceKey(),
        provider: usage.provider,
        device: usage.device,
        tariff: usage.tariff,
        estimated: usage.estimatedCredits,
        project: usage.projectId,
        projectName: projects.name,
        amount: usage.chargedCredits,
        after: usage.balanceAfter,
      })
      .from(usage)
      .leftJoin(
        projects,
        and(
          eq(projects.id, usage.projectId),
          eq(projects.organizationId, usage.organizationId),
        ),
      )
      .where(
        and(
          eq(usage.organizationId, args.org),
          older(usage.createdAt, usage.id, 1),
          args.owner ? undefined : eq(usage.userId, args.actor),
          gte(usage.createdAt, from),
          sql`${usage.createdAt}<=${until}`,
          args.search
            ? or(
                labelMatch(args.search),
                sql`lower(replace(replace(${usage.id}||' '||${usage.provider}||' '||${serviceKey()}||' '||coalesce(${usage.device},'')||' '||coalesce(${projects.domain},'')||' '||coalesce(${projects.name},'')||' '||coalesce(${usage.projectId},''),'ي','ی'),'ك','ک')) like ${term} escape '!'`,
              )
            : undefined,
          args.project ? eq(usage.projectId, args.project) : undefined,
          args.service ? eq(serviceKey(), args.service) : undefined,
        ),
      )
      .orderBy(desc(usage.createdAt), desc(usage.id))
      .limit(limit ?? 2147483647),
    args.owner && !args.project && !args.service
      ? db
          .select({
            id: payments.id,
            at: payments.settledAt,
            service: payments.provider,
            amount: payments.amountCredits,
            after: payments.balanceAfter,
          })
          .from(payments)
          .where(
            and(
              eq(payments.organizationId, args.org),
              older(payments.settledAt, payments.id, 0),
              gte(payments.settledAt, from),
              sql`${payments.settledAt}<=${until}`,
              args.search
                ? or(
                    labelMatch(args.search, true),
                    sql`lower(${payments.id}||' '||${payments.provider}) like ${term} escape '!'`,
                  )
                : undefined,
              eq(payments.status, "credited"),
            ),
          )
          .orderBy(desc(payments.settledAt), desc(payments.id))
          .limit(limit ?? 2147483647)
      : [],
  ]);
  const items = [
    ...refunds.map((r) => ({
      source: 2,
      ...r,
      amount: -r.amount,
      service: "برگشت اعتبار",
      project: null,
      projectName: null,
      tariff: null,
      device: null,
      provider: "reversal",
      estimated: null,
    })),
    ...debits.map((r) => ({
      source: 1,
      ...r,
      amount: -r.amount,
      after: args.owner ? r.after : null,
    })),
    ...credits.map((r) => ({
      source: 0,
      ...r,
      provider: r.service,
      device: null,
      tariff: null,
      estimated: null,
      project: null,
      projectName: null,
      at: r.at ?? "",
    })),
  ];
  const sorted = sort(items, (a, b) =>
    a.at === b.at
      ? a.id === b.id
        ? b.source - a.source
        : a.id < b.id
          ? 1
          : -1
      : a.at < b.at
        ? 1
        : -1,
  );
  if (cursor) return sorted.slice(0, 26);
  return args.page == null
    ? sorted
    : sorted.slice(args.page * 25, args.page * 25 + 26);
}
