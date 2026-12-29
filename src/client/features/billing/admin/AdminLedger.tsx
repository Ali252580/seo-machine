import { useState } from "react";
import type { AdminBillingOverview } from "@/server/billing/admin-overview";
import { formatPersianDate } from "@/shared/format";
import { exportAdminUsage } from "@/serverFunctions/admin-billing";
import { AdminTable, EmptyRow } from "./AdminTable";
import { date, usd, featureLabel } from "./format";
export function AdminLedger({
  section,
  usage,
  visiblePayments,
  usageCount,
  search,
  actorCounts,
  range,
}: {
  section: "admin-usage" | "admin-payments";
  usage: AdminBillingOverview["usage"];
  visiblePayments: AdminBillingOverview["payments"];
  usageCount: number;
  search: string;
  actorCounts: AdminBillingOverview["actorCounts"];
  range: { from: string; to: string };
}) {
  const [page, setPage] = useState(0);
  const total =
    section === "admin-usage" ? usage.length : visiblePayments.length;
  const pages = Math.ceil(total / 25);
  const current = Math.max(0, Math.min(pages - 1, page));
  const start = current * 25;
  const pager = pages > 1 && (
    <div className="flex items-center justify-center gap-4 text-sm">
      <button
        type="button"
        className="btn btn-sm"
        disabled={!current}
        onClick={() => setPage(current - 1)}
      >
        قبلی
      </button>
      <span aria-live="polite">
        صفحهٔ {(current + 1).toLocaleString("fa-IR")} از{" "}
        {pages.toLocaleString("fa-IR")}
      </span>
      <button
        type="button"
        className="btn btn-sm"
        disabled={current === pages - 1}
        onClick={() => setPage(current + 1)}
      >
        بعدی
      </button>
    </div>
  );
  const [exportState, setExportState] = useState<"idle" | "pending" | "error">(
    "idle",
  );
  const exportUsage = async () => {
    setExportState("pending");
    try {
      const csv = await exportAdminUsage({ data: { range, search } });
      const url = URL.createObjectURL(
        new Blob(["\uFEFF", csv], {
          type: "text/csv;charset=utf-8",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `usage-${range.from}-${range.to}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      setExportState("idle");
    } catch {
      setExportState("error");
    }
  };
  return section === "admin-usage" ? (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-base-content/60">
          {actorCounts && (
            <span className="block">
              شخصی {actorCounts.user.toLocaleString("fa-IR")} · سیستمی{" "}
              {actorCounts.system.toLocaleString("fa-IR")} · نامشخص{" "}
              {actorCounts.unknown.toLocaleString("fa-IR")}
            </span>
          )}
          {usageCount.toLocaleString("fa-IR")} رکورد در این بازه. نمایش تا ۵۰۰
          ردیف اخیر. خروجی شامل همهٔ موارد مطابق جست‌وجو در کل بازه است.
        </p>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={exportState === "pending"}
          onClick={() => void exportUsage()}
        >
          خروجی CSV مصرف
        </button>
        {exportState === "error" && (
          <span role="alert">
            دریافت خروجی انجام نشد. بازه را کوتاه‌تر کنید و دوباره تلاش کنید.
          </span>
        )}
      </div>
      <AdminTable id="admin-usage" title="دفتر مصرف">
        <thead>
          <tr>
            <th>کاربر</th>
            <th>حساب</th>
            <th>پروژه</th>
            <th>ابزار</th>
            <th>ارائه‌دهنده</th>
            <th>هزینهٔ پایه</th>
            <th>اعتبار کسرشده</th>
            <th>موجودی پس از مصرف</th>
            <th>تاریخ</th>
          </tr>
        </thead>
        <tbody>
          {usage.length === 0 ? (
            <tr>
              <td colSpan={9}>مصرفی در این بازه یا جست‌وجو ثبت نشده است.</td>
            </tr>
          ) : (
            usage.slice(start, start + 25).map((row) => (
              <tr key={row.id}>
                <td dir="ltr">{row.userEmail}</td>
                <td>{row.organizationName}</td>
                <td>
                  <bdi>{row.projectName ?? row.projectId ?? "—"}</bdi>
                </td>
                <td>{featureLabel(row.feature)}</td>
                <td>{row.provider}</td>
                <td dir="ltr">${(row.rawCostMicros / 1_000_000).toFixed(5)}</td>
                <td>{row.chargedCredits.toLocaleString("fa-IR")}</td>
                <td>{row.balanceAfter.toLocaleString("fa-IR")}</td>
                <td>
                  {formatPersianDate(row.createdAt, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </AdminTable>
      {pager}
    </>
  ) : (
    <>
      <AdminTable id="admin-payments" title="تاریخچه شارژها">
        <thead>
          <tr>
            <th>سازمان</th>
            <th>روش</th>
            <th>وضعیت</th>
            <th>اعتبار کیف پول</th>
            <th>مبلغ پرداختی</th>
            <th>تاریخ</th>
          </tr>
        </thead>
        <tbody>
          {visiblePayments.length === 0 && (
            <EmptyRow columns={6}>
              شارژی در این بازه یا جست‌وجو پیدا نشد.
            </EmptyRow>
          )}
          {visiblePayments.slice(start, start + 25).map((row) => (
            <tr key={row.id}>
              <td>{row.organizationName}</td>
              <td>
                {
                  {
                    nextpay: "نکست‌پی",
                    zarinpal: "زرین‌پال",
                    usdt_trc20: "تتر TRC20",
                    admin_credit: "شارژ دستی ادمین",
                  }[row.provider]
                }
              </td>
              <td>{paymentStatus(row.status)}</td>
              <td dir="ltr">{usd(row.amountUsd)}</td>
              <td>
                {row.amountIrt != null
                  ? `${(row.amountIrt * 10).toLocaleString("fa-IR")} ریال`
                  : row.amountUsdtMicros != null
                    ? `${(row.amountUsdtMicros / 1_000_000).toLocaleString("fa-IR", { maximumFractionDigits: 6 })} تتر`
                    : "—"}
              </td>
              <td>{date(row.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </AdminTable>
      {pager}
    </>
  );
}

function paymentStatus(status: string) {
  return (
    (
      {
        pending: "در انتظار",
        verified: "تأییدشده",
        credited: "واریزشده",
        failed: "ناموفق",
      } as Record<string, string>
    )[status] ?? status
  );
}
