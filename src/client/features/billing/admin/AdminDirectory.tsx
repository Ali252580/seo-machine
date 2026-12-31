import { HealthInfo } from "./CustomerHealth";
import { AUTUMN_SEO_DATA_CREDITS_PER_USD as creditsPerDollar } from "@/shared/billing";
import type { AdminBillingOverview } from "@/server/billing/admin-overview";
import type { AdminBillingRows } from "./filterAdminBilling";
import { AdminRow, AdminTable, EmptyRow } from "./AdminTable";
import { date, usd } from "./format";
import { useState } from "react";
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
  const [page, setPage] = useState(0),
    [size, setSize] = useState(25),
    [wallet, setWallet] = useState("");
  const wallets = visibleWorkspaces.filter(
    (w) =>
      !wallet ||
      (wallet === "missing"
        ? !w.walletExists
        : w.walletExists &&
          (wallet === "empty" ? w.balanceUsd === 0 : w.balanceUsd > 0)),
  );
  const start =
    Math.min(page, Math.max(0, Math.ceil(wallets.length / size) - 1)) * size;
  return (
    <>
      {section === "admin-accounts" && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <select
            className="select select-sm w-auto"
            aria-label="وضعیت کیف پول"
            value={wallet}
            onChange={(e) => {
              setPage(0);
              setWallet(e.target.value);
            }}
          >
            <option value="">همهٔ اکانت‌ها</option>
            <option value="missing">فاقد کیف پول</option>
            <option value="empty">موجودی صفر</option>
            <option value="active">دارای اعتبار</option>
          </select>
          <select
            className="select select-sm w-auto"
            aria-label="تعداد ردیف"
            value={size}
            onChange={(e) => {
              setPage(0);
              setSize(Number(e.target.value));
            }}
          >
            {[25, 50, 100].map((n) => (
              <option key={n} value={n}>
                {n.toLocaleString("fa")} ردیف
              </option>
            ))}
          </select>
          {wallets.length.toLocaleString("fa")} اکانت
          {wallets.length > size && (
            <div className="flex gap-2">
              <button
                className="btn btn-sm"
                disabled={!start}
                onClick={() => setPage(start / size - 1)}
              >
                قبلی
              </button>
              <button
                className="btn btn-sm"
                disabled={start + size >= wallets.length}
                onClick={() => setPage(start / size + 1)}
              >
                بعدی
              </button>
            </div>
          )}
        </div>
      )}
      {section === "admin-accounts" && (
        <AdminTable
          title="فضاهای کاری و موجودی"
          columns={[
            "سازمان",
            "مالک",
            "اعضا",
            "پروژهٔ فعال",
            "موجودی و شارژ دستی",
            "شارژ در بازه",
            "پرداخت موفق",
            "مصرف در بازه",
          ]}
        >
          <tbody>
            {wallets.length === 0 && (
              <EmptyRow columns={8}>فضای کاری پیدا نشد.</EmptyRow>
            )}
            {wallets.slice(start, start + size).map((row) => (
              <AdminRow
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
                  <small className="block">
                    <bdi>{row.id.slice(-8)}</bdi>
                  </small>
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
                  {row.walletExists && (
                    <div>
                      {Math.round(
                        row.balanceUsd * creditsPerDollar,
                      ).toLocaleString("fa")}{" "}
                      اعتبار · <bdi>{usd(row.balanceUsd)}</bdi>
                    </div>
                  )}
                  {row.walletExists && data.walletRialsPerDollar ? (
                    <div>
                      {Math.round(
                        row.balanceUsd * data.walletRialsPerDollar,
                      ).toLocaleString("fa-IR")}{" "}
                      ریال تقریبی
                    </div>
                  ) : null}
                  <WalletCreditForm
                    walletExists={row.walletExists}
                    owner={row.ownerEmail}
                    projects={row.projectCount}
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
              </AdminRow>
            ))}
          </tbody>
        </AdminTable>
      )}

      {section === "admin-projects" && (
        <AdminTable
          title="پروژه‌ها و اتصال‌ها"
          columns={[
            "پروژه",
            "فضای کاری",
            "مالک",
            "وضعیت پروژه",
            "سرچ کنسول",
            "گوگل آنالیتیکس",
            "ردیابی رتبه",
          ]}
        >
          <tbody>
            {visibleProjects.length === 0 ? (
              <tr>
                <td colSpan={7}>پروژه‌ای برای نمایش پیدا نشد.</td>
              </tr>
            ) : (
              visibleProjects.map((row) => {
                const workspace = workspaceById.get(row.organizationId);
                return (
                  <AdminRow key={row.id}>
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
                  </AdminRow>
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
