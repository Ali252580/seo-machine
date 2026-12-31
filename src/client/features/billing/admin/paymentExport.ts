import type { AdminBillingOverview } from "@/server/billing/admin-overview";
import { cell } from "@/shared/adminUsage";
export function exportPayments(rows: AdminBillingOverview["payments"]) {
  saveRows("payments.csv", [
    [
      "شناسه",
      "اکانت",
      "شناسه اکانت",
      "روش",
      "نوع",
      "وضعیت",
      "ارزش بسته USD",
      "اعتبار افزوده",
      "موجودی پس از شارژ",
      "ریال پرداختی",
      "تتر پرداختی",
      "مبلغ نقدی دستی",
      "واحد نقدی",
      "ثبت UTC",
      "تأیید UTC",
      "شارژ UTC",
      "بازپرداخت UTC",
    ],
    ...rows.map((r) => {
      const paid = r.status === "credited" || r.status === "verified";
      return [
        r.id,
        r.organizationName,
        r.organizationId,
        r.provider,
        r.paymentKind,
        r.status,
        r.amountUsd,
        r.status === "credited" ? r.amountCredits : null,
        r.balanceAfter,
        paid && r.amountIrt != null ? r.amountIrt * 10 : null,
        paid && r.amountUsdtMicros != null
          ? r.amountUsdtMicros / 1000000
          : null,
        r.cash?.amount ?? null,
        r.cash?.currency ?? null,
        r.createdAt,
        r.verifiedAt,
        r.settledAt,
        r.refundedAt,
      ];
    }),
  ]);
}
export function saveRows(name: string, rows: Parameters<typeof cell>[0][][]) {
  const csv = rows.map((row) => row.map(cell).join(",")).join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }),
  );
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}
