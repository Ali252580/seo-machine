import { RecoveryPanel, Reconciliation } from "./RecoveryPanel";
import { GuestAccess } from "./GuestAccess";
import { OrganizationTeam } from "./OrganizationTeam";
import { HealthInfo, Stage } from "./CustomerHealth";
import { Cases, Limits } from "./CustomerOps";
import type { DirectoryResult } from "@/server/billing/admin-directory";
import { staffRoles } from "@/shared/adminActions";
import { AccountControls } from "./AccountControls";
import { AdminHistory } from "./AdminHistory";
import { WalletCreditForm } from "./WalletCreditForm";
import { date, usd, featureLabel } from "./format";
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
  const session = data.sessions[0]?.at;

  const params = new URLSearchParams(back.split("?")[1]);
  const dated = new URLSearchParams(params);
  dated.set("from", range.from);
  dated.set("to", range.to);
  const backLink = (
    <a
      href={back}
      className="inline-flex items-center min-h-11 text-primary font-medium hover:underline"
    >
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
    <div className="space-y-4">
      <div className={card}>
        {backLink}
        <h2 className="text-xl font-bold">{subject.name}</h2>
        {u && (
          <p>
            <bdi>{u.email}</bdi>
          </p>
        )}
        {u && <Stage steps={u.milestones ?? []} />}
        <bdi className="text-xs text-base-content/65">{subject.id}</bdi>
      </div>
      <nav className="admin-profile-tabs" aria-label="بخش‌های پرونده">
        {tabs.map(([k, label]) => (
          <a
            key={k}
            className={
              "btn btn-sm " + (active === k ? "btn-primary" : "btn-ghost")
            }
            aria-current={active === k ? "page" : undefined}
            href={"?" + dated + "&tab=" + k}
          >
            {org && k === "members" ? "اعضا" : label}
          </a>
        ))}
      </nav>
      {active === "summary" && (
        <div className="grid gap-3 md:grid-cols-3">
          <div className={card}>
            <strong>{org ? "سازمان" : "حساب کاربر"}</strong>
            <p>تاریخ ثبت {date(subject.createdAt)}</p>
            {u ? (
              <>
                <p>
                  {staffRoles[u.liveRankAdmin ? "owner" : u.staffRole]} ·{" "}
                  {u.blocked.includes("account") ? "غیرفعال" : "فعال"} ·{" "}
                  {u.emailVerified ? "ایمیل تأییدشده" : "ایمیل تأییدنشده"}
                </p>
                <p>آخرین نشست {session ? date(session) : "ثبت نشده"}</p>
              </>
            ) : (
              <>
                <p>
                  مالک <bdi>{workspaces[0].ownerEmail ?? "ثبت نشده"}</bdi>
                </p>
                <p>{users.length} عضو</p>
              </>
            )}
          </div>
          <div className={card}>
            <strong>مصرف {org ? "سازمان" : "شخصی"} در بازه</strong>
            <p dir="ltr" className="text-xl text-right">
              {usd(subject.usageUsd)}
            </p>
            <p>
              {date(range.from)} تا {date(range.to)}
            </p>
            {u && (
              <p>
                آخرین مصرف در بازه{" "}
                {u.lastUsageAt ? date(u.lastUsageAt) : "ثبت نشده"}
              </p>
            )}
          </div>
          <div className={card}>
            <strong>
              {projects.filter((p) => !p.archivedAt).length} پروژهٔ فعال
            </strong>
            {workspaces.map((w) => (
              <p key={w.id}>
                <a
                  className="link"
                  href={"/admin/organizations/" + encodeURIComponent(w.id)}
                >
                  {w.name}
                </a>{" "}
                · موجودی <bdi>{usd(w.balanceUsd)}</bdi> ·{" "}
                {w.plan ?? "بدون پلن ثبت‌شده"}
              </p>
            ))}
          </div>
        </div>
      )}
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
                <strong>{p.domain || p.name}</strong> ·{" "}
                {names.get(p.organizationId)} {p.archivedAt && " · بایگانی"}
                {p.health && <HealthInfo h={p.health} />}
                {org && !p.archivedAt && p.domain?.trim() && (
                  <GuestAccess
                    data={data}
                    project={p.id}
                    refresh={refreshWallet}
                  />
                )}
                <p>
                  {p.searchConsoleSite
                    ? "اتصال سرچ کنسول ثبت شده"
                    : "بدون اتصال سرچ کنسول"}{" "}
                  ·{" "}
                  {p.analyticsPropertyId
                    ? "آنالیتیکس ثبت شده"
                    : "بدون آنالیتیکس"}
                </p>
                <p>
                  آخرین بررسی رتبه{" "}
                  {p.rankTracking?.lastCheckedAt
                    ? date(p.rankTracking.lastCheckedAt)
                    : "ثبت نشده"}
                </p>
                <p>
                  آخرین ممیزی{" "}
                  {run
                    ? date(run.started) +
                      " · " +
                      {
                        failed: "ناموفق",
                        completed: "کامل",
                        running: "در حال اجرا",
                      }[run.status]
                    : "ثبت نشده"}
                </p>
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
              <strong>
                {w.name} · موجودی سازمان <bdi>{usd(w.balanceUsd)}</bdi>
              </strong>
              <p>
                مصرف همهٔ اعضا <bdi>{usd(w.usageUsd)}</bdi> · شارژ در بازه{" "}
                <bdi>{usd(w.topupsUsd)}</bdi>
              </p>
              {org && <Attribution data={data} />}
              <WalletCreditForm
                expectedBalance={Math.round(w.balanceUsd * credits)}
                organizationId={w.id}
                organizationName={w.name}
                rate={data.walletRialsPerDollar}
                onSaved={refreshWallet}
              />
            </div>
          ))}
          <section className={card}>
            <strong>شارژهای سازمان‌ها</strong>
            {!data.payments.length && <p>پرداختی در این بازه ثبت نشده است.</p>}
            {data.payments.map((p) => (
              <p key={p.id}>
                {p.organizationName} · {date(p.createdAt)} ·{" "}
                {p.provider === "admin_credit" ? "شارژ دستی" : p.provider} ·{" "}
                {p.status} · <bdi>{usd(p.amountUsd)}</bdi>
              </p>
            ))}
          </section>
          <section className={card}>
            <strong>
              {org ? "مصرف سازمان" : "مصرف شخصی"} · {data.usage.length} درخواست
            </strong>
            {data.usage.map((r) => (
              <p className="border-t border-base-200 pt-2" key={r.id}>
                {date(r.createdAt)} · {r.organizationName} ·{" "}
                {r.projectName ?? "بدون پروژه"} · {r.userEmail} ·{" "}
                {featureLabel(r.feature)} · {r.chargedCredits} اعتبار
              </p>
            ))}
          </section>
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
      اعتبار مصرفی در بازه · کاربران {amounts.user} · سیستم {amounts.system} ·
      نامشخص {amounts.unknown} · جمع{" "}
      {amounts.user + amounts.system + amounts.unknown}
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
