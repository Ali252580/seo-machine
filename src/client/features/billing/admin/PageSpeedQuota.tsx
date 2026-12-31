import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getPageSpeedLimits,
  setPageSpeedLimits,
} from "@/serverFunctions/admin-speed";
const fa = (n: number) => n.toLocaleString("fa-IR");
const parse = (text: string) =>
  text
    .trim()
    .replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)))
    .replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c)));
export function PageSpeedQuota({ accountId }: { accountId?: string }) {
  const client = useQueryClient();
  const key = ["admin-pagespeed-quota", accountId];
  const q = useQuery({
    queryKey: key,
    queryFn: () => getPageSpeedLimits(),
    retry: false,
    gcTime: 0,
  });
  const [draft, setDraft] = useState<{
    project: string;
    psi: string;
    psiMinute: string;
  } | null>(null);
  const save = useMutation({
    mutationFn: (data: { project: number; psi: number; psiMinute: number }) =>
      setPageSpeedLimits({ data }),
    onSuccess: (data) => {
      setDraft(null);
      client.setQueryData(key, data);
      void client.invalidateQueries({ queryKey: ["speed"] });
      void client.invalidateQueries({ queryKey: ["platform-admin-billing"] });
    },
  });
  const data = q.data;
  if (!data)
    return (
      <p role="status">
        {q.isPending
          ? "دریافت سهمیهٔ PageSpeed…"
          : "سهمیهٔ PageSpeed دریافت نشد."}
      </p>
    );
  const value = draft ?? {
    project: String(data.project),
    psi: String(data.psi),
    psiMinute: String(data.psiMinute),
  };
  const project = Number(parse(value.project)),
    psi = Number(parse(value.psi)),
    psiMinute = Number(parse(value.psiMinute));
  const valid =
    Object.values(value).every((x) => /^\d{1,6}$/.test(parse(x))) &&
    project <= psi &&
    psi <= 25000 &&
    psiMinute >= 1 &&
    psiMinute <= 30;
  return (
    <section
      className="space-y-4 rounded-xl border border-base-300 bg-base-100 p-4 sm:p-5"
      aria-labelledby="psi-heading"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="psi-heading" className="text-base font-bold">
          سهمیهٔ PageSpeed
        </h2>
        <span className="text-sm">
          {!data.enabled
            ? "بررسی غیرفعال"
            : data.hasKey
              ? "کلید اختصاصی گوگل"
              : "بدون کلید اختصاصی"}
        </span>
      </header>
      <div className="flex flex-wrap items-center gap-2 rounded-lg bg-base-200 p-3 text-sm">
        <strong>
          امروز به وقت جهانی · {fa(data.used)} از {fa(data.psi)} تلاش برای
          دریافت نتیجه
        </strong>
        <span>
          · {fa(Math.max(0, data.psi - data.used))} باقی‌مانده در کل سامانه
        </span>
        <span>
          · در ۶۰ ثانیهٔ اخیر {fa(data.minuteUsed)} از {fa(data.psiMinute)}
        </span>
        <button
          type="button"
          className="btn btn-sm btn-ghost ms-auto min-h-11"
          disabled={q.isFetching}
          onClick={() => void q.refetch()}
        >
          به‌روزرسانی مصرف
        </button>
      </div>
      {data.receipts && (
        <p className="text-sm">
          اجراهای دارای رسید {fa(data.receipts.runs)} · کسر از شارژ اکانت‌ها{" "}
          {fa(data.receipts.credits)} اعتبار. تلاش ناموفق می‌تواند سهمیهٔ گوگل
          مصرف کند.
        </p>
      )}
      {!!data.receipts?.rows?.length && (
        <details className="text-sm leading-7">
          <summary className="cursor-pointer py-2">
            مصرف به تفکیک دستگاه از ابتدای ماه میلادی
          </summary>
          <ul>
            {data.receipts.rows.map((r) => (
              <li key={r.provider + ":" + r.device} className="py-1">
                <strong>
                  {r.provider === "pagespeed" ? "PageSpeed" : "پاسخ سرور"} ·{" "}
                  {r.device === "mobile"
                    ? "موبایل"
                    : r.device === "desktop"
                      ? "دسکتاپ"
                      : "دستگاه ثبت نشده"}
                </strong>{" "}
                · امروز {fa(r.today)} اجرا و {fa(r.todayCredits)} اعتبار · این
                ماه {fa(r.runs)} اجرا و {fa(r.credits)} اعتبار
              </li>
            ))}
          </ul>
        </details>
      )}
      {data.retryAt && (
        <p role="status">
          محدودیت گوگل تا{" "}
          {new Date(data.retryAt).toLocaleString("fa-IR", {
            timeZone: "Asia/Tehran",
          })}{" "}
          به وقت تهران
        </p>
      )}
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid && !save.isPending)
            save.mutate({ project, psi, psiMinute });
        }}
      >
        <div className="grid min-w-0 gap-4 sm:grid-cols-3">
          {(["project", "psi", "psiMinute"] as const).map((field) => (
            <label
              key={field}
              className="flex min-w-0 flex-col gap-2 text-sm font-medium"
            >
              {field === "psiMinute"
                ? "سقف کل در ۶۰ ثانیه"
                : field === "psi"
                  ? "سقف روزانهٔ کل سامانه"
                  : "سقف روزانهٔ هر پروژه"}
              <input
                className="input w-full min-w-0"
                dir="ltr"
                inputMode="numeric"
                maxLength={6}
                required
                disabled={save.isPending}
                value={value[field]}
                onChange={(e) => {
                  save.reset();
                  setDraft({ ...value, [field]: e.target.value });
                }}
              />
            </label>
          ))}
        </div>
        <p className="text-sm leading-7 text-base-content/75">
          این سقف‌ها تعداد درخواست‌های ارسالی به گوگل را محدود می‌کنند. سهمیهٔ
          خود گوگل در Google Cloud تعیین می‌شود. شمارنده‌های روزانه هر روز ساعت
          ۰۰:۰۰ به وقت UTC صفر می‌شوند.
        </p>
        {!valid && (
          <p role="alert">
            سقف روزانه باید بین ۰ و ۲۵٬۰۰۰ و سقف دقیقه‌ای بین ۱ و ۳۰ باشد. سقف
            هر پروژه نباید از سقف کل بیشتر باشد.
          </p>
        )}
        {valid && project === 0 && (
          <p role="status">
            با ذخیرهٔ صفر، ارسال درخواست PageSpeed برای همهٔ پروژه‌ها متوقف
            می‌شود.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            className="btn btn-primary min-h-11"
            disabled={!valid || save.isPending || (!draft && data.fromAdmin)}
          >
            {save.isPending ? "در حال ذخیره…" : "ذخیرهٔ سهمیه"}
          </button>
          {save.isError ? (
            <span role="alert">
              سهمیه ذخیره نشد. دسترسی مدیریت را بررسی کنید.
            </span>
          ) : (
            <span role="status" className="text-sm">
              {save.isSuccess
                ? "سهمیه ذخیره شد."
                : data.fromAdmin
                  ? "تنظیم‌شده در پنل مدیریت"
                  : "پیش‌فرض سرور"}
            </span>
          )}
        </div>
      </form>
    </section>
  );
}
