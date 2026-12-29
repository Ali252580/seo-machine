import { HealthInfo } from "./CustomerHealth";
import { AUTUMN_SEO_DATA_CREDITS_PER_USD as creditsPerDollar } from "@/shared/billing";
import type { AdminBillingOverview } from "@/server/billing/admin-overview";
import type { AdminBillingRows } from "./filterAdminBilling";
import { AdminTable, EmptyRow } from "./AdminTable";
import { date, usd } from "./format";
import { WalletCreditForm } from "./WalletCreditForm";
export function AdminDirectory({
  section,
  data,
  rows,
  refreshWallet,
}: {
  section: "admin-users" | "admin-accounts" | "admin-projects";
  data: AdminBillingOverview;
  rows: AdminBillingRows;
  refreshWallet: () => void;
}) {
  const {
    workspaceById,

    visibleProjects,
    visibleWorkspaces,
  } = rows;
  return (
    <>
      {section === "admin-accounts" && (
        <AdminTable id="admin-accounts" title="فضاهای کاری و موجودی">
          <thead>
            <tr>
              <th>سازمان</th>
              <th>مالک</th>
              <th>اعضا</th>
              <th>پروژهٔ فعال</th>
              <th>موجودی و شارژ دستی</th>
              <th>شارژ در بازه</th>
              <th>پرداخت موفق</th>
              <th>مصرف در بازه</th>
            </tr>
          </thead>
          <tbody>
            {visibleWorkspaces.length === 0 && (
              <EmptyRow columns={8}>فضای کاری پیدا نشد.</EmptyRow>
            )}
            {visibleWorkspaces.map((row) => (
              <tr
                key={row.id}
                id={`workspace-${row.id}`}
                className="scroll-mt-4 target:bg-primary/10"
              >
                <td>
                  <a
                    className="link link-primary"
                    href={"/admin/organizations/" + encodeURIComponent(row.id)}
                  >
                    {row.name}
                  </a>
                </td>
                <td dir="ltr">{row.ownerEmail ?? "—"}</td>
                <td>{row.memberCount.toLocaleString("fa-IR")}</td>
                <td>
                  {row.projectCount.toLocaleString("fa-IR")}
                  <div className="text-xs">
                    {data.projects
                      .filter(
                        (p) => p.organizationId === row.id && !p.archivedAt,
                      )
                      .map((p) => (
                        <bdi key={p.id} className="block">
                          {p.domain || p.name}
                        </bdi>
                      ))}
                  </div>
                </td>
                <td>
                  <div dir="ltr">{usd(row.balanceUsd)}</div>
                  {data.walletRialsPerDollar ? (
                    <div>
                      {Math.round(
                        row.balanceUsd * data.walletRialsPerDollar,
                      ).toLocaleString("fa-IR")}{" "}
                      ریال
                    </div>
                  ) : null}
                  <WalletCreditForm
                    expectedBalance={Math.round(
                      row.balanceUsd * creditsPerDollar,
                    )}
                    organizationId={row.id}
                    organizationName={row.name}
                    rate={data.walletRialsPerDollar}
                    onSaved={refreshWallet}
                  />
                </td>
                <td dir="ltr">{usd(row.topupsUsd)}</td>
                <td>{row.successfulPayments.toLocaleString("fa-IR")}</td>
                <td dir="ltr">{usd(row.usageUsd)}</td>
              </tr>
            ))}
          </tbody>
        </AdminTable>
      )}

      {section === "admin-projects" && (
        <AdminTable id="admin-projects" title="پروژه‌ها و اتصال‌ها">
          <thead>
            <tr>
              <th>پروژه</th>
              <th>فضای کاری</th>
              <th>مالک</th>
              <th>وضعیت پروژه</th>
              <th>سرچ کنسول</th>
              <th>گوگل آنالیتیکس</th>
              <th>ردیابی رتبه</th>
            </tr>
          </thead>
          <tbody>
            {visibleProjects.length === 0 ? (
              <tr>
                <td colSpan={7}>پروژه‌ای برای نمایش پیدا نشد.</td>
              </tr>
            ) : (
              visibleProjects.map((row) => {
                const workspace = workspaceById.get(row.organizationId);
                return (
                  <tr key={row.id}>
                    <td>
                      <div className="font-medium">
                        {row.name === "Default" ? "پیش‌فرض" : row.name}
                      </div>
                      <div className="mt-1 text-xs text-base-content/60">
                        <bdi>{row.domain ?? "دامنه ثبت نشده"}</bdi>
                      </div>
                    </td>
                    <td>{workspace?.name ?? "—"}</td>
                    <td dir="ltr">{workspace?.ownerEmail ?? "—"}</td>
                    <td>
                      {row.archivedAt ? (
                        "بایگانی‌شده"
                      ) : row.health ? (
                        <HealthInfo h={row.health} />
                      ) : (
                        "فعال"
                      )}
                    </td>
                    <td>
                      <ConnectionDetail value={row.searchConsoleSite} />
                    </td>
                    <td>
                      <ConnectionDetail
                        value={row.analyticsProperty || row.analyticsPropertyId}
                      />
                    </td>
                    <td>
                      {row.rankTracking ? (
                        <>
                          <div>پیکربندی فعال</div>
                          <div className="text-xs text-base-content/60">
                            {row.rankTracking.lastCheckedAt
                              ? `آخرین بررسی ${date(row.rankTracking.lastCheckedAt)}`
                              : "در انتظار اولین بررسی"}
                          </div>
                        </>
                      ) : (
                        "غیرفعال"
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </AdminTable>
      )}
    </>
  );
}

function ConnectionDetail({ value }: { value: string | null }) {
  if (!value) return <span className="text-base-content/60">متصل نشده</span>;
  return (
    <>
      <span className="badge badge-success badge-soft badge-sm">
        اتصال ثبت‌شده
      </span>
      <div className="mt-1 max-w-56 break-all text-xs">
        <bdi>{value}</bdi>
      </div>
    </>
  );
}
