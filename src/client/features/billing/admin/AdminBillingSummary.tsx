import type { AdminBillingOverview } from "@/server/billing/admin-overview";
import { AdminRow, AdminTable, EmptyRow } from "./AdminTable";
import { usd, money, featureLabel } from "./format";
export function AdminBillingSummary({ data }: { data: AdminBillingOverview }) {
  return (
    <>
      <details className="text-xs leading-6 text-base-content/75">
        <summary className="cursor-pointer font-medium">
          جزئیات محاسبهٔ هزینه و مصرف
        </summary>
        <p className="text-xs leading-6 text-base-content/60">
          موجودی‌ها فعلی‌اند. فروش و مصرف مربوط به بازهٔ انتخابی‌اند. جزئیات
          مصرف از زمان نصب این نسخه ثبت شده‌اند. حاشیهٔ مصرف، سود خالص نیست.
          هزینهٔ رتبه‌یابی بر اساس نرخ هر جست‌وجو برآورد می‌شود.
        </p>
      </details>

      <h2 className="text-base font-bold">کاربران و پروژه‌ها</h2>
      <div className="grid gap-2 grid-cols-2 xl:grid-cols-4">
        <Stat
          label="کاربران"
          value={data.summary.users.toLocaleString("fa-IR")}
        />
        <Stat
          label="سازمان‌ها"
          value={data.summary.organizations.toLocaleString("fa-IR")}
        />
        <Stat
          label="پروژه‌های فعال"
          value={data.summary.activeProjects.toLocaleString("fa-IR")}
        />
        <Stat
          label="پروژه‌های متصل به گوگل"
          value={data.summary.connectedProjects.toLocaleString("fa-IR")}
        />
      </div>

      <h2 className="text-base font-bold">فروش و موجودی</h2>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="موجودی کل فضاهای کاری"
          value={money(data.summary.totalBalanceUsd, data.walletRialsPerDollar)}
        />
        <Stat
          label="اعتبار فروخته‌شده در بازه"
          value={money(data.summary.salesUsd, data.walletRialsPerDollar)}
        />
        <Stat
          label="شارژ دستی مدیر"
          value={money(
            data.summary.manualCreditsUsd,
            data.walletRialsPerDollar,
          )}
        />
        <Stat
          label="پرداخت‌های موفق"
          value={data.summary.successfulPayments.toLocaleString("fa-IR")}
        />
      </div>

      <h2 className="text-base font-bold">هزینه و مصرف</h2>
      <div className="grid gap-2 grid-cols-2 xl:grid-cols-5 max-xl:[&>div:last-child]:col-span-2">
        <Stat
          label="هزینهٔ پایهٔ سرویس‌ها"
          value={usd(data.report.rawCostUsd)}
        />
        <Stat label="اعتبار مصرف‌شده" value={usd(data.report.chargedUsd)} />
        <Stat label="حاشیهٔ مصرف" value={usd(data.report.marginUsd)} />
        <Stat
          label="پرداخت ثبت‌شده به ریال"
          value={(data.report.paidIrt * 10).toLocaleString("fa-IR")}
        />
        <Stat
          label="پرداخت ثبت‌شده تتر"
          value={data.report.paidUsdt.toFixed(2)}
        />
      </div>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-base-300 bg-base-100 p-4">
      <div className="text-sm text-base-content/75">{label}</div>
      <div
        className="mt-1 wrap-anywhere text-base sm:text-lg font-bold tabular-nums"
        dir="auto"
      >
        {value}
      </div>
    </div>
  );
}
export function AdminBillingBreakdown({
  report,
}: {
  report: AdminBillingOverview["report"];
}) {
  return (
    <>
      <AdminTable
        title="فروش بسته‌های شارژ"
        columns={["بسته", "تعداد فروش موفق", "اعتبار فروخته‌شده"]}
      >
        <tbody>
          {report.packages.length === 0 && (
            <EmptyRow columns={3}>
              در این بازه فروش بسته‌ای ثبت نشده است.
            </EmptyRow>
          )}
          {report.packages.map((row) => (
            <AdminRow key={row.amountUsd}>
              <td dir="ltr">{usd(row.amountUsd)}</td>
              <td>{row.count.toLocaleString("fa-IR")}</td>
              <td>{row.soldCredits.toLocaleString("fa-IR")}</td>
            </AdminRow>
          ))}
        </tbody>
      </AdminTable>
      <AdminTable
        title="مصرف به تفکیک ابزار و ارائه‌دهنده"
        columns={[
          "ابزار / ارائه‌دهنده",
          "تعداد ثبت",
          "هزینهٔ پایه",
          "مصرف اعتبار",
          "حاشیهٔ مصرف",
        ]}
      >
        <tbody>
          {!report.byFeature.length && !report.byProvider.length && (
            <EmptyRow columns={5}>در این بازه مصرفی ثبت نشده است.</EmptyRow>
          )}
          {[...report.byFeature, ...report.byProvider].map((row, index) => (
            <AdminRow key={`${index}-${row.id}`}>
              <td>{featureLabel(row.id)}</td>
              <td>{row.calls.toLocaleString("fa-IR")}</td>
              <td dir="ltr">{usd(row.rawCostUsd)}</td>
              <td dir="ltr">{usd(row.chargedUsd)}</td>
              <td dir="ltr">{usd(row.marginUsd)}</td>
            </AdminRow>
          ))}
        </tbody>
      </AdminTable>
    </>
  );
}
