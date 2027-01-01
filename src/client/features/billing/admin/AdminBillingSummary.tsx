import type { AdminBillingOverview } from "@/server/billing/admin-overview";
import { AdminRow, AdminTable, EmptyRow } from "./AdminTable";
import { AUTUMN_SEO_DATA_CREDITS_PER_USD as units } from "@/shared/billing";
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
      <p className="text-sm">
        فروش بر اساس زمان شارژ موفق به وقت{" "}
        {data.range?.zone === "Asia/Tehran" ? "تهران" : "جهانی"} محاسبه می‌شود.
        معادل ریالی اعتبار با نرخ امروز تقریبی است. مبنای تعرفهٔ ردیابی ممکن است
        با هزینهٔ واقعی تأمین‌کننده تفاوت داشته باشد.
      </p>
      {data.summary.undated > 0 && (
        <p>
          شارژهای قدیمی با تاریخ تسویهٔ نامشخص ·{" "}
          {data.summary.undated.toLocaleString("fa")} سفارش ·{" "}
          {data.summary.undatedCredits.toLocaleString("fa")} اعتبار · جدا از
          فروش
        </p>
      )}
      {data.summary.missingWallets > 0 && (
        <p>
          کیف پول {data.summary.missingWallets.toLocaleString("fa")} اکانت ثبت
          نشده است.
        </p>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        <Stat
          label="دریافت بانکی"
          value={(data.report.paidIrt * 10).toLocaleString("fa") + " ریال"}
        />
        <Stat
          label="دریافت تتر"
          value={
            data.report.paidUsdt?.toLocaleString("fa", {
              maximumFractionDigits: 6,
            }) ?? "—"
          }
        />
      </div>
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

      {data.summary.refunded > 0 && (
        <p>
          برگشت اعتبار {data.summary.refunded.toLocaleString("fa")} · خالص بانکی{" "}
          {(
            (data.report.paidIrt - data.summary.refundedIrt) *
            10
          ).toLocaleString("fa")}{" "}
          ریال · برگشت دستی {data.summary.manualRefund.IRR.toLocaleString("fa")}{" "}
          ریال و {usd(data.summary.manualRefund.USD)}
        </p>
      )}
      {data.summary.manual && (
        <details className="text-sm leading-7">
          <summary>تفکیک شارژ دستی</summary>
          <p>
            وجه ثبت‌شده {data.summary.manual.IRR.toLocaleString("fa")} ریال و{" "}
            {usd(data.summary.manual.USD)}
          </p>
          <p>
            هدیه {data.summary.manual.grants.toLocaleString("fa")} اعتبار ·
            اصلاح افزایشی {data.summary.manual.adjustments.toLocaleString("fa")}{" "}
            اعتبار · نوع نامشخص{" "}
            {data.summary.manual.unknown.toLocaleString("fa")} رسید
          </p>
        </details>
      )}
      <h2 className="text-base font-bold">هزینه و مصرف</h2>
      <div className="grid gap-2 grid-cols-2 xl:grid-cols-5 max-xl:[&>div:last-child]:col-span-2">
        <Stat
          label="مبنای تعرفهٔ سرویس‌ها"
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
      <p className="text-sm">
        هر دو جدول همان مصرف را از دو زاویه نشان می‌دهند. جمع آن‌ها را با هم
        حساب نکنید.
      </p>
      {(["byFeature", "byProvider"] as const).map((group) => (
        <AdminTable
          key={group}
          title={
            group === "byFeature"
              ? "مصرف به تفکیک ابزار"
              : "مصرف به تفکیک ارائه‌دهنده"
          }
          columns={[
            "ابزار / ارائه‌دهنده",
            "کل ثبت‌ها",
            "دارای هزینه",
            "مبنای تعرفه",
            "مصرف اعتبار",
            "حاشیهٔ مصرف",
          ]}
        >
          <tbody>
            {!report[group].length && (
              <EmptyRow columns={6}>در این بازه مصرفی ثبت نشده است.</EmptyRow>
            )}
            {report[group].map((row, index) => (
              <AdminRow key={`${index}-${row.id}`}>
                <td>{featureLabel(row.id)}</td>
                <td>{row.calls.toLocaleString("fa-IR")}</td>
                <td>{row.billable?.toLocaleString("fa-IR") ?? "—"}</td>
                <td dir="ltr">{usd(row.rawCostUsd)}</td>
                <td dir="ltr">
                  {Math.round(row.chargedUsd * units).toLocaleString("fa-IR")}
                </td>
                <td dir="ltr">{usd(row.marginUsd)}</td>
              </AdminRow>
            ))}
          </tbody>
        </AdminTable>
      ))}
    </>
  );
}
