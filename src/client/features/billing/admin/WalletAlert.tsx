import { useQuery } from "@tanstack/react-query";
import { fetchWalletAlerts } from "@/serverFunctions/recovery";
import type { walletAlerts } from "@/server/billing/daily-wallet";

type Run = Awaited<ReturnType<typeof walletAlerts>>["runs"][number];
const num = (n: number) => n.toLocaleString("fa-IR");
const time = (run: Run) =>
  new Date(run.checkedAt).toLocaleString("fa-IR", {
    timeZone: "Asia/Tehran",
    dateStyle: "short",
    timeStyle: "short",
  });

function Snapshot({ run }: { run: Run }) {
  return (
    <div className="space-y-2">
      <p>
        {time(run)} به وقت ایران ·{" "}
        {run.origin === "cron" ? "اجرای زمان‌بندی‌شده" : "اجرای پشتیبان پنل"} ·{" "}
        {num(run.total)} کیف پول · {num(run.issues.length)} اختلاف ·{" "}
        {num(run.unknown)} نیازمند بررسی
      </p>
      {run.stats && (
        <p className="text-sm leading-7">
          فاقد کیف پول {num(run.stats.missing)} · ماندهٔ منفی{" "}
          {num(run.stats.negative)} · پرداخت تأییدشده بدون شارژ{" "}
          {num(run.stats.verified)} · رزرو منقضی {num(run.stats.expired)} ·
          برآورد بر پایهٔ اعتبار اولیهٔ قدیمی {num(run.stats.legacy)}
        </p>
      )}
      {run.issues.length > 0 && (
        <ul className="list-disc ps-5">
          {run.issues.map((i) => (
            <li key={i.id}>
              {i.name ? (
                <a
                  className="link"
                  href={
                    "/admin/organizations/" +
                    encodeURIComponent(i.id) +
                    "?tab=usage"
                  }
                >
                  {i.name}
                </a>
              ) : (
                "سازمان حذف‌شده"
              )}{" "}
              · {i.difference < 0 ? "کسری" : "مازاد"}{" "}
              {num(Math.abs(i.difference))} اعتبار
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function WalletAlert({
  account,
  detail,
}: {
  account?: string;
  detail: boolean;
}) {
  const query = useQuery({
    queryKey: ["platform-admin-billing", account, "wallet-alerts"],
    queryFn: () => fetchWalletAlerts(),
    retry: false,
    staleTime: 60000,
    refetchInterval: 300000,
    gcTime: 0,
  });
  const latest = query.data?.runs[0];
  const history = query.data?.runs.slice(1) ?? [];
  const error = query.isError || query.data?.failed;
  const issues = latest?.issues.length ?? 0;
  const unknown = latest?.unknown ?? 0;
  return (
    <div className="space-y-2 text-sm">
      {error && (
        <p role="alert" className="alert alert-warning">
          نتیجهٔ جدید بررسی روزانه در دسترس نیست. اطلاعات قبلی ممکن است قدیمی
          باشد.
        </p>
      )}
      {query.data?.configured === false && (
        <p role="alert" className="alert alert-warning">
          کلید زمان‌بندی سرور تنظیم نشده است. بررسی پشتیبان هنگام باز شدن پنل
          انجام می‌شود.
        </p>
      )}
      {latest && (issues > 0 || unknown > 0) && (
        <div
          role="alert"
          className={"alert " + (issues ? "alert-error" : "alert-warning")}
        >
          <span>
            هشدار تطبیق کیف پول‌ها در {time(latest)} · {num(issues)} اختلاف ·{" "}
            {num(unknown)} نیازمند بررسی
          </span>
          {!detail && (
            <a
              className="link font-bold"
              href="/admin/billing#admin-reconciliation"
            >
              مشاهدهٔ گزارش
            </a>
          )}
        </div>
      )}
      {detail && latest && (
        <section className="rounded-xl border border-base-300 p-4 bg-base-100 space-y-2">
          <h2 className="font-bold">آخرین بررسی روزانه</h2>
          <Snapshot run={latest} />
          <p className="text-xs">
            این نتیجه مربوط به زمان بررسی است. جدول زیر وضعیت فعلی را نشان
            می‌دهد.
          </p>
          {history.length > 0 && (
            <details>
              <summary className="cursor-pointer">بررسی‌های قبلی</summary>
              {history.map((run) => (
                <div key={run.day} className="border-t border-base-300 py-2">
                  <Snapshot run={run} />
                </div>
              ))}
            </details>
          )}
        </section>
      )}
    </div>
  );
}
