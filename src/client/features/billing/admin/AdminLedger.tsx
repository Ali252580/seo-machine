import type { AdminBillingOverview } from "@/server/billing/admin-overview";
import { formatPersianDate } from "@/shared/format";
import { billingUsageCsv } from "@/client/features/billing/admin-export";
import { AdminTable, EmptyRow } from "./AdminTable";
import { date, usd, featureLabel } from "./format";
export function AdminLedger({
  usage,
  visiblePayments,
  usageCount,
  range,
}: {
  usage: AdminBillingOverview["usage"];
  visiblePayments: AdminBillingOverview["payments"];
  usageCount: number;
  range: { from: string; to: string };
}) {
  const exportUsage = () => {
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", billingUsageCsv(usage)], {
        type: "text/csv;charset=utf-8",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `usage-${range.from}-${range.to}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-base-content/60">
          {usageCount.toLocaleString("fa-IR")} رکورد در این بازه. جست‌وجو و
          خروجی به ۵۰۰ رکورد آخر محدود است.
        </p>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={exportUsage}
        >
          خروجی CSV مصرف
        </button>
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
            usage.map((row) => (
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
          {visiblePayments.map((row) => (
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
