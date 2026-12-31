import { inFinanceRange, type FinanceRange } from "@/shared/financeRange";
import { exportPayments } from "./paymentExport";
import { useState } from "react";
import type { AdminBillingOverview } from "@/server/billing/admin-overview";
import { formatPersianDate } from "@/shared/format";
import { useQuery } from "@tanstack/react-query";
import {
  adminUsagePage,
  exportAdminUsage,
} from "@/serverFunctions/admin-billing";
import { AdminRow, AdminTable, EmptyRow } from "./AdminTable";
import { date, usd, featureLabel } from "./format";
export function AdminLedger({
  section,
  visiblePayments,
  usageCount,
  search,
  actorCounts,
  range,
}: {
  section: "admin-usage" | "admin-payments";

  visiblePayments: AdminBillingOverview["payments"];
  usageCount: number;
  search: string;
  actorCounts: AdminBillingOverview["actorCounts"];
  range: FinanceRange;
}) {
  const [basis, setBasis] = useState("createdAt"),
    [status, setStatus] = useState(""),
    [method, setMethod] = useState("");
  const filtered = visiblePayments.filter((row) => {
    const at =
      basis === "createdAt"
        ? row.createdAt
        : basis === "settledAt"
          ? row.settledAt
          : basis === "verifiedAt"
            ? row.verifiedAt
            : row.refundedAt;
    return (
      inFinanceRange(at, range) &&
      (!status || status === row.status) &&
      (!method || method === row.provider)
    );
  });
  const [page, setPage] = useState(0);
  const [asOf] = useState(() => new Date().toISOString());
  const query = useQuery({
    queryKey: ["admin-usage", range, search, page, asOf],
    queryFn: () => adminUsagePage({ data: { range, search, page, asOf } }),
    enabled: section === "admin-usage",
    gcTime: 0,
  });
  const usage = query.data?.items ?? [];
  const total =
    section === "admin-usage" ? (query.data?.total ?? 0) : filtered.length;
  const pages = Math.ceil(total / 25);
  const current = Math.max(0, Math.min(pages - 1, page));
  const start = current * 25;
  function changePage(index: number) {
    setPage(index);
    const table = document.getElementById(section + "-table");
    if (table) {
      table.scrollIntoView({ block: "start" });
      table.querySelector("h2")?.focus({ preventScroll: true });
    }
  }
  const pager = pages > 1 && (
    <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
      <button
        type="button"
        className="btn btn-sm"
        disabled={!current}
        onClick={() => changePage(current - 1)}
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
        onClick={() => changePage(current + 1)}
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
      const csv = await exportAdminUsage({ data: { range, search, asOf } });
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
          {usageCount.toLocaleString("fa-IR")} رکورد در بازه ·{" "}
          {total.toLocaleString("fa")} نتیجه با این فیلتر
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
      <AdminTable
        id={section + "-table"}
        title={"دفتر مصرف · " + total.toLocaleString("fa") + " نتیجه"}
        columns={[
          "کاربر",
          "حساب",
          "پروژه",
          "ابزار",
          "ارائه‌دهنده",
          "هزینهٔ پایه",
          "اعتبار کسرشده",
          "موجودی پس از مصرف",
          "تاریخ",
        ]}
      >
        <tbody>
          {query.isError ? (
            <EmptyRow columns={9}>دریافت مصرف انجام نشد.</EmptyRow>
          ) : query.isPending ? (
            <EmptyRow columns={9}>در حال دریافت…</EmptyRow>
          ) : usage.length === 0 ? (
            <tr>
              <td colSpan={9}>مصرفی در این بازه یا جست‌وجو ثبت نشده است.</td>
            </tr>
          ) : (
            usage.map((row) => (
              <AdminRow key={row.id}>
                <td dir="ltr">
                  {row.userEmail}
                  <small className="block select-all">{row.id}</small>
                </td>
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
              </AdminRow>
            ))
          )}
        </tbody>
      </AdminTable>
      {pager}
    </>
  ) : (
    <>
      <div className="flex flex-wrap gap-2">
        {[
          {
            label: "مبنای تاریخ",
            value: basis,
            set: setBasis,
            options: {
              createdAt: "ثبت سفارش",
              verifiedAt: "تأیید",
              settledAt: "شارژ",
              refundedAt: "بازپرداخت",
            },
          },
          {
            label: "وضعیت",
            value: status,
            set: setStatus,
            options: {
              "": "همهٔ وضعیت‌ها",
              pending: "در انتظار",
              verified: "تأیید بدون شارژ",
              credited: "شارژ شده",
              failed: "ناموفق",
            },
          },
          {
            label: "روش",
            value: method,
            set: setMethod,
            options: {
              "": "همهٔ روش‌ها",
              nextpay: "نکست‌پی",
              zarinpal: "زرین‌پال",
              usdt_trc20: "تتر",
              admin_credit: "دستی",
            },
          },
        ].map((x) => (
          <label key={x.label} className="grid gap-1 text-xs">
            {x.label}
            <select
              className="select select-sm"
              value={x.value}
              onChange={(e) => {
                x.set(e.target.value);
                setPage(0);
              }}
            >
              {Object.entries(x.options).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <button
        className="btn btn-outline btn-sm"
        disabled={!filtered.length}
        onClick={() => exportPayments(filtered)}
      >
        خروجی CSV شارژهای انتخابی
      </button>
      <AdminTable
        id={section + "-table"}
        title={"تاریخچه شارژها · " + total.toLocaleString("fa") + " نتیجه"}
        columns={[
          "سازمان",
          "روش",
          "وضعیت",
          "اعتبار افزوده و ارزش بسته",
          "موجودی پس از شارژ",
          "مبلغ پرداختی",
          "تاریخ",
        ]}
      >
        <tbody>
          {filtered.length === 0 && (
            <EmptyRow columns={7}>
              شارژی در این بازه یا جست‌وجو پیدا نشد.
            </EmptyRow>
          )}
          {filtered.slice(start, start + 25).map((row) => (
            <AdminRow key={row.id}>
              <td>
                {row.organizationName}
                <small className="block">
                  <bdi>{row.organizationId.slice(-8)}</bdi>
                </small>
                <PaymentReceipt row={row} />
              </td>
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
              <td>
                <bdi dir="ltr">
                  {row.status === "credited"
                    ? "+" + row.amountCredits.toLocaleString("fa")
                    : "—"}
                </bdi>
                <small className="block">{usd(row.amountUsd)}</small>
              </td>
              <td>{row.balanceAfter?.toLocaleString("fa") ?? "ثبت نشده"}</td>
              <td>{actualPaid(row)}</td>
              <td>
                ثبت {date(row.createdAt)}
                <br />
                شارژ {row.settledAt ? date(row.settledAt) : "—"}
              </td>
            </AdminRow>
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

function PaymentReceipt({
  row,
}: {
  row: AdminBillingOverview["payments"][number];
}) {
  return (
    <details>
      <summary>رسید</summary>
      <p>
        {row.paymentKind === "manual_grant"
          ? "اعتبار هدیه"
          : row.paymentKind === "manual_cash_received"
            ? "وجه دریافت‌شده"
            : row.paymentKind === "adjustment"
              ? "اصلاح افزایشی"
              : ""}
      </p>
      <bdi className="select-all wrap-anywhere">{row.id}</bdi>
      <p>مرجع {row.maskedRef ?? "—"}</p>
      {row.entryId && (
        <p>
          شناسهٔ ثبت مالی <bdi className="select-all">{row.entryId}</bdi>
        </p>
      )}
      {row.refundedAt && <p>برگشت کامل در {date(row.refundedAt)}</p>}
      {row.status === "verified" && (
        <p>
          تلاش برای شارژ {row.attempts} ·{" "}
          {row.retryAt && row.attempts < 8
            ? "بررسی مجدد از " + new Date(row.retryAt).toLocaleString("fa-IR")
            : "نیازمند بررسی"}
        </p>
      )}
      {row.status === "pending" && (
        <p>
          از ثبت سفارش{" "}
          {Math.max(
            0,
            Math.floor((Date.now() - Date.parse(row.createdAt)) / 3600000),
          ).toLocaleString("fa")}{" "}
          ساعت گذشته است.
        </p>
      )}
      <p>نرخ ثبت‌شده {row.rateRials?.toLocaleString("fa") ?? "—"}</p>
      <p>زمان تأیید {row.verifiedAt ? date(row.verifiedAt) : "—"}</p>
    </details>
  );
}

function actualPaid(row: AdminBillingOverview["payments"][number]) {
  return row.status === "pending" || row.status === "failed"
    ? "—"
    : row.cash
      ? row.cash.amount.toLocaleString("fa") +
        " " +
        (row.cash.currency === "IRR" ? "ریال" : "دلار")
      : row.amountIrt != null
        ? `${(row.amountIrt * 10).toLocaleString("fa-IR")} ریال`
        : row.amountUsdtMicros != null
          ? `${(row.amountUsdtMicros / 1_000_000).toLocaleString("fa-IR", { maximumFractionDigits: 6 })} تتر`
          : "—";
}
