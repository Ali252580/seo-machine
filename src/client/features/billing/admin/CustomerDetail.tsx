import { RecoveryPanel, Reconciliation } from "./RecoveryPanel";
import { GuestAccess } from "./GuestAccess";
import { OrganizationTeam } from "./OrganizationTeam";
import { HealthInfo, Stage } from "./CustomerHealth";
import { Cases, Limits } from "./CustomerOps";
import type { DirectoryResult } from "@/server/billing/admin-directory";
import { ArrowRight } from "lucide-react";
import {
  DirectoryIdentity,
  RecordIdentifier,
  StatusLabel,
} from "./DirectoryIdentity";
import { CustomerSummary } from "./CustomerSummary";
import { AccountControls } from "./AccountControls";
import { AdminHistory } from "./AdminHistory";
import { WalletCreditForm } from "./WalletCreditForm";
import { CustomerUsage } from "./CustomerUsage";
import { actualPaid } from "./LedgerDetails";
import { date, featureLabel, paymentStatus } from "./format";
import { AUTUMN_SEO_DATA_CREDITS_PER_USD as credits } from "@/shared/billing";
const roles: Record<string, string> = {
  owner: "مالک",
  admin: "مدیر سازمان",
  member: "عضو",
  viewer: "مشاهده‌گر",
  editor: "ویرایشگر",
};
const sections = [
  ["summary", "خلاصه"],
  ["members", "عضویت‌ها"],
  ["projects", "پروژه‌ها"],
  ["usage", "مصرف و اعتبار"],
  ["access", "دسترسی‌ها"],
  ["support", "پشتیبانی"],
  ["history", "تاریخچه"],
] as const;
const card =
  "rounded-xl border border-base-300 p-4 bg-base-100 space-y-2 text-sm wrap-anywhere";
function selectTab(tabs: readonly (typeof sections)[number][], tab: string) {
  return tabs.find(([k]) => k === tab)?.[0] ?? "summary";
}
export function CustomerDetail({
  data,
  back,
  tab,
  account,
  refreshWallet,
}: {
  data: DirectoryResult;
  back: string;
  tab: string;
  account?: string;
  refreshWallet: () => void;
}) {
  const { directory: d, workspaces, projects, users, range } = data;
  const org = d.view === "organizations";
  const u = org ? undefined : users[0];
  const subject = org ? workspaces[0] : u;
  const tabs = sections.filter(([k]) => !org || k !== "access");
  const active = selectTab(tabs, tab);
  const names = new Map([
    ...data.actors.map((x) => [x.id, x.email] as const),
    ...workspaces.map((w) => [w.id, w.name] as const),
    ...users.map((x) => [x.id, x.email] as const),
  ]);

  const params = new URLSearchParams(back.split("?")[1]);
  const dated = new URLSearchParams(params);
  dated.set("from", range.from);
  dated.set("to", range.to);
  const backLink = (
    <a
      href={back}
      className="inline-flex gap-2 items-center min-h-11 text-primary text-sm font-medium hover:underline"
    >
      <ArrowRight aria-hidden size={17} />
      بازگشت به فهرست {org ? "سازمان‌ها" : "کاربران"}
    </a>
  );
  if (!subject)
    return (
      <div className={card}>
        {backLink}
        <p>پرونده‌ای با این شناسه پیدا نشد.</p>
      </div>
    );
  return (
    <div className="directory-profile space-y-4">
      <div className="directory-profile-header">
        {backLink}
        <div className="directory-profile-name">
          <DirectoryIdentity
            name={subject.name}
            contact={org ? workspaces[0].ownerEmail : u?.email}
            org={org}
          />
          {u && (
            <div className="directory-profile-state">
              <StatusLabel user={u} />
              <Stage steps={u.milestones ?? []} />
            </div>
          )}
          <RecordIdentifier key={subject.id} id={subject.id} />
        </div>
        <nav className="admin-profile-tabs" aria-label="بخش‌های پرونده">
          {tabs.map(([k, label]) => (
            <a
              key={k}
              aria-current={active === k ? "page" : undefined}
              href={"?" + dated + "&tab=" + k}
            >
              {org && k === "members" ? "اعضا" : label}
            </a>
          ))}
        </nav>
      </div>
      {active === "summary" && <CustomerSummary data={data} />}
      {active === "members" && org && (
        <OrganizationTeam
          data={data}
          refresh={refreshWallet}
          account={account}
        />
      )}
      {active === "members" && u && (
        <section className={card}>
          {!workspaces.length && <p>عضویتی ثبت نشده است.</p>}
          {u.workspaces.map((w) => (
            <p key={w.id}>
              <a
                className="link"
                href={
                  "/admin/organizations/" +
                  encodeURIComponent(w.id) +
                  "?tab=members"
                }
              >
                {w.name}
              </a>{" "}
              · {roles[w.role] ?? w.role}
            </p>
          ))}
          <h3 className="font-bold">دعوت‌های در انتظار</h3>
          {!data.invites.length && <p>دعوت فعالی وجود ندارد.</p>}
          {data.invites.map((i) => (
            <p key={i.id}>
              {i.name} · {roles[i.role ?? "member"] ?? i.role} · انقضا{" "}
              {date(i.expires)}
            </p>
          ))}
        </section>
      )}
      {active === "projects" && (
        <section className="grid gap-3 sm:grid-cols-2">
          {!projects.length && <p>پروژه‌ای ثبت نشده است.</p>}
          {projects.map((p) => {
            const run = data.runs.find((r) => r.projectId === p.id);
            return (
              <div key={p.id} className={card}>
                <h3 className="font-bold text-base">
                  <bdi>{p.domain || p.name}</bdi>
                </h3>
                <div className="flex flex-wrap gap-2 items-center">
                  <bdi>{names.get(p.organizationId)}</bdi>
                  {p.archivedAt && (
                    <span className="badge badge-soft">بایگانی</span>
                  )}
                </div>
                {p.health && <HealthInfo h={p.health} />}
                {org && !p.archivedAt && p.domain?.trim() && (
                  <GuestAccess
                    data={data}
                    project={p.id}
                    refresh={refreshWallet}
                  />
                )}
                <dl className="profile-values">
                  <div>
                    <dt>اتصال سرچ کنسول</dt>
                    <dd>{p.searchConsoleSite ? "ثبت شده" : "ثبت نشده"}</dd>
                  </div>
                  <div>
                    <dt>اتصال آنالیتیکس</dt>
                    <dd>{p.analyticsPropertyId ? "ثبت شده" : "ثبت نشده"}</dd>
                  </div>
                  <div>
                    <dt>آخرین بررسی رتبه</dt>
                    <dd>
                      {p.rankTracking?.lastCheckedAt
                        ? date(p.rankTracking.lastCheckedAt)
                        : "ثبت نشده"}
                    </dd>
                  </div>
                  <div>
                    <dt>آخرین ممیزی</dt>
                    <dd>
                      {run
                        ? date(run.started) +
                          " · " +
                          {
                            failed: "ناموفق",
                            completed: "کامل",
                            running: "در حال اجرا",
                          }[run.status]
                        : "ثبت نشده"}
                    </dd>
                  </div>
                </dl>
              </div>
            );
          })}
        </section>
      )}
      {active === "access" && u && (
        <div className={card}>
          <AccountControls key={u.id} account={u} />
        </div>
      )}
      {active === "support" && (
        <section className={card}>
          <Support data={data} refreshWallet={refreshWallet} />
        </section>
      )}
      {(active === "usage" || active === "history") && (
        <form className="admin-report-filters">
          {Array.from(params.entries()).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <input type="hidden" name="tab" value={active} />
          <label>
            از تاریخ (UTC)
            <input
              required
              type="date"
              name="from"
              className="input block w-full"
              defaultValue={range.from}
            />
          </label>
          <label>
            تا تاریخ (UTC)
            <input
              required
              type="date"
              name="to"
              className="input block w-full"
              defaultValue={range.to}
            />
          </label>
          <button className="btn btn-sm">اعمال بازه</button>
        </form>
      )}
      {active === "history" && (
        <AdminHistory events={data.events} names={names} />
      )}
      {active === "usage" && (
        <>
          {org && <Reconciliation ledger={data.ledger} />}{" "}
          {data.ops && <Limits data={data} refresh={refreshWallet} />}
          {workspaces.map((w) => (
            <div key={w.id} className={card}>
              <h3 className="font-bold text-base">
                <bdi>{w.name}</bdi>
              </h3>
              <dl className="profile-values">
                <div>
                  <dt>موجودی اکانت</dt>
                  <dd>
                    {w.walletExists
                      ? Math.round(w.balanceUsd * credits).toLocaleString(
                          "fa",
                        ) + " اعتبار"
                      : "کیف پول ثبت نشده"}
                  </dd>
                </div>
                <div>
                  <dt>مصرف همهٔ اعضا</dt>
                  <dd>
                    {Math.round(w.usageUsd * credits).toLocaleString("fa")}{" "}
                    اعتبار
                  </dd>
                </div>
                <div>
                  <dt>شارژ در بازه</dt>
                  <dd>
                    {Math.round(w.topupsUsd * credits).toLocaleString("fa")}{" "}
                    اعتبار
                  </dd>
                </div>
              </dl>
              {org && <Attribution data={data} />}
              <WalletCreditForm
                walletExists={w.walletExists}
                owner={w.ownerEmail}
                projects={w.projectCount}
                expectedBalance={Math.round(w.balanceUsd * credits)}
                organizationId={w.id}
                organizationName={w.name}
                rate={data.walletRialsPerDollar}
                onSaved={refreshWallet}
              />
            </div>
          ))}
          <section className={card}>
            <strong>سوابق شارژ اکانت‌ها</strong>
            {!data.payments.length && <p>پرداختی در این بازه ثبت نشده است.</p>}
            {data.payments.map((p) => (
              <p key={p.id}>
                {p.organizationName} · {date(p.createdAt)} ·{" "}
                {featureLabel(p.provider)} ·{" "}
                {p.refundedAt ? "برگشت کامل" : paymentStatus(p.status)} · بستهٔ{" "}
                {p.amountCredits.toLocaleString("fa")} اعتباری · پرداختی{" "}
                {actualPaid(p)}
              </p>
            ))}
          </section>
          <CustomerUsage
            key={JSON.stringify([data.directory.id, data.range])}
            org={org}
            rows={data.usage}
          />
        </>
      )}
    </div>
  );
}

function Attribution({ data }: { data: DirectoryResult }) {
  const amounts = { user: 0, system: 0, unknown: 0 };
  for (const r of data.usage) amounts[r.actorType] += r.chargedCredits;
  return (
    <p>
      اعتبار مصرفی در بازه · کاربران {amounts.user.toLocaleString("fa")} · سیستم{" "}
      {amounts.system.toLocaleString("fa")} · نامشخص{" "}
      {amounts.unknown.toLocaleString("fa")} · جمع{" "}
      {(amounts.user + amounts.system + amounts.unknown).toLocaleString("fa")}
    </p>
  );
}

function Support({
  data,
  refreshWallet,
}: {
  data: DirectoryResult;
  refreshWallet: () => void;
}) {
  const u = data.directory.view === "users" ? data.users[0] : undefined;
  const { projects } = data;
  return (
    <>
      {u && data.logins && (
        <RecoveryPanel key={u.id} data={data} refresh={refreshWallet} />
      )}
      {u && data.ops && (
        <Cases data={data} customer={u.id} refresh={refreshWallet} />
      )}
      <strong className="block">موارد نیازمند بررسی</strong>
      {projects.map((p) =>
        p.health && !p.archivedAt ? (
          <div key={p.id}>
            {p.domain || p.name}
            <HealthInfo h={p.health} />
          </div>
        ) : null,
      )}
      {u && !u.emailVerified && <p>ایمیل تأیید نشده است.</p>}
    </>
  );
}
