import type { AdminBillingOverview } from "@/server/billing/admin-overview";
import { date } from "./format";
export function UsageId({ id }: { id: string }) {
  return (
    <details>
      <summary className="cursor-pointer text-xs text-primary">
        شناسهٔ مصرف
      </summary>
      <small className="block select-all wrap-anywhere">{id}</small>
    </details>
  );
}
export function PaymentReceipt({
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
      <p>
        نرخ ثبت‌شده{" "}
        {row.rateRials
          ? row.rateRials.toLocaleString("fa") + " ریال برای هر دلار"
          : "—"}
      </p>
      <p>زمان تأیید {row.verifiedAt ? date(row.verifiedAt) : "—"}</p>
    </details>
  );
}

export function actualPaid(row: AdminBillingOverview["payments"][number]) {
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
