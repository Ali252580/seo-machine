import type { AdminBillingOverview } from "@/server/billing/admin-overview";
import { AdminTable } from "./AdminTable";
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

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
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

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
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

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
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
      <div className="text-sm text-base-content/60">{label}</div>
      <div
        className="mt-1 break-words text-lg font-bold tabular-nums"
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
      <AdminTable title="فروش بسته‌های شارژ">
        <thead>
          <tr>
            <th>بسته</th>
            <th>تعداد فروش موفق</th>
            <th>اعتبار فروخته‌شده</th>
          </tr>
        </thead>
        <tbody>
          {report.packages.map((row) => (
            <tr key={row.amountUsd}>
              <td dir="ltr">{usd(row.amountUsd)}</td>
              <td>{row.count.toLocaleString("fa-IR")}</td>
              <td>{row.soldCredits.toLocaleString("fa-IR")}</td>
            </tr>
          ))}
        </tbody>
      </AdminTable>
      <AdminTable title="مصرف به تفکیک ابزار و ارائه‌دهنده">
        <thead>
          <tr>
            <th>ابزار / ارائه‌دهنده</th>
            <th>تعداد ثبت</th>
            <th>هزینهٔ پایه</th>
            <th>مصرف اعتبار</th>
            <th>حاشیهٔ مصرف</th>
          </tr>
        </thead>
        <tbody>
          {[...report.byFeature, ...report.byProvider].map((row, index) => (
            <tr key={`${index}-${row.id}`}>
              <td>{featureLabel(row.id)}</td>
              <td>{row.calls.toLocaleString("fa-IR")}</td>
              <td dir="ltr">{usd(row.rawCostUsd)}</td>
              <td dir="ltr">{usd(row.chargedUsd)}</td>
              <td dir="ltr">{usd(row.marginUsd)}</td>
            </tr>
          ))}
        </tbody>
      </AdminTable>
    </>
  );
}
