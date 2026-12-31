import { AUTUMN_SEO_DATA_CREDITS_PER_USD as creditsPerDollar } from "@/shared/billing";
import { Link } from "@tanstack/react-router";
import type { AdminBillingOverview } from "@/server/billing/admin-overview";
import type { AdminBillingRows } from "./filterAdminBilling";
import { AccountControls } from "./AccountControls";
import { WalletCreditForm } from "./WalletCreditForm";
import { money, featureLabel, date } from "./format";
export type Account = AdminBillingOverview["users"][number];
type DirectoryProps = {
  data: Pick<AdminBillingOverview, "projects" | "walletRialsPerDollar">;
  rows: Pick<AdminBillingRows, "workspaceById" | "matchesWorkspace">;
  refreshWallet: () => void;
};
const roles: Record<string, string> = {
  owner: "مالک",
  admin: "مدیر",
  member: "عضو",
  viewer: "مشاهده‌گر",
  editor: "ویرایشگر",
};
export function UserDetails({
  account,
  rows,
  data,
  refreshWallet,
}: DirectoryProps & { account: Account }) {
  return (
    <div className="grid gap-3 border-t border-base-200 bg-base-200/40 p-3 text-sm sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,0.55fr)]">
      <div className="min-w-0 space-y-3">
        {!account.workspaces.length && <p>این کاربر عضو هیچ فضای کاری نیست.</p>}
        {account.workspaces.map((w) => {
          const wallet = rows.workspaceById.get(w.id);
          const projects = data.projects.filter(
            (p) => p.organizationId === w.id && !p.archivedAt,
          );
          return (
            <section
              className="rounded-xl border border-base-300 bg-base-100 p-4 space-y-3"
              key={w.id}
            >
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-bold wrap-anywhere">
                  <a
                    className="link link-primary"
                    href={"/admin/organizations/" + encodeURIComponent(w.id)}
                  >
                    <bdi>{w.name}</bdi>
                  </a>
                </h3>
                <span className="badge badge-sm badge-ghost">
                  {roles[w.role] ?? w.role}
                </span>
                {wallet && (
                  <span className="text-xs text-base-content/65">
                    {wallet.memberCount.toLocaleString("fa-IR")} عضو
                  </span>
                )}
              </div>
              {wallet && wallet.projectCount > projects.length && (
                <a
                  className="link link-primary text-sm"
                  href={"/admin/organizations/" + encodeURIComponent(w.id)}
                >
                  مشاهدهٔ هر {wallet.projectCount.toLocaleString("fa")} پروژهٔ
                  فعال
                </a>
              )}
              {projects.length ? (
                <ul className="divide-y divide-base-200">
                  {projects.map((p) => (
                    <li
                      key={p.id}
                      className="flex flex-wrap justify-between gap-2 py-2 text-xs"
                    >
                      <bdi className="font-medium wrap-anywhere">
                        {p.domain || p.name}
                      </bdi>
                      <span>
                        {p.searchConsoleSite
                          ? "سرچ کنسول متصل"
                          : "بدون سرچ کنسول"}{" "}
                        ·{" "}
                        {p.analyticsPropertyId
                          ? "آنالیتیکس متصل"
                          : "بدون آنالیتیکس"}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : wallet?.projectCount ? null : (
                <p className="text-xs text-base-content/60">
                  پروژهٔ فعالی ندارد.
                </p>
              )}
              {wallet && (
                <div className="border-t border-base-200 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong>
                      {wallet.memberCount > 1
                        ? "موجودی اکانت مشترک"
                        : "موجودی اکانت"}
                    </strong>
                    <span>
                      {money(wallet.balanceUsd, data.walletRialsPerDollar)}
                    </span>
                  </div>
                  {wallet.memberCount > 1 && (
                    <p className="text-xs text-base-content/70 mt-2">
                      افزایش موجودی برای همهٔ اعضای این فضا قابل استفاده است.
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap items-start justify-between gap-2">
                    <WalletCreditForm
                      walletExists={wallet.walletExists}
                      owner={wallet.ownerEmail}
                      projects={wallet.projectCount}
                      expectedBalance={Math.round(
                        wallet.balanceUsd * creditsPerDollar,
                      )}
                      organizationId={w.id}
                      organizationName={w.name}
                      rate={data.walletRialsPerDollar}
                      onSaved={refreshWallet}
                    />
                    {rows.matchesWorkspace(w.id) && (
                      <Link
                        className="link link-hover text-primary text-xs mt-2"
                        to="/admin/billing"
                        hash={"workspace-" + w.id}
                      >
                        جزئیات کیف پول
                      </Link>
                    )}
                  </div>
                </div>
              )}
            </section>
          );
        })}
      </div>
      <div className="space-y-4 rounded-xl border border-base-300 bg-base-100 p-4 self-start">
        <h3 className="font-bold">مشخصات و دسترسی</h3>
        <dl className="space-y-3 text-xs">
          <div className="flex justify-between gap-2">
            <dt>تاریخ عضویت</dt>
            <dd>{date(account.createdAt)}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>ایمیل</dt>
            <dd>{account.emailVerified ? "تأیید شده" : "تأیید نشده"}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>آخرین مصرف در بازه</dt>
            <dd>
              {account.lastUsageAt && account.lastFeature
                ? featureLabel(account.lastFeature) +
                  " · " +
                  date(account.lastUsageAt)
                : "ثبت نشده"}
            </dd>
          </div>
        </dl>
        <AccountControls account={account} />
      </div>
    </div>
  );
}
