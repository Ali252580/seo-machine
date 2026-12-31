import { planLabel } from "./format";
import { AdminRow, AdminGrid } from "./AdminTable";
import { keys as typedKeys } from "remeda";
import { formText } from "@/client/lib/formText";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useState } from "react";
import type { AdminBillingOverview as Overview } from "@/server/billing/admin-overview";
import { getGrowth, changeExclusion } from "@/serverFunctions/growth";
import {
  growthModel,
  retention,
  firstPayments,
  type GrowthRow,
} from "./growth-model";
const n = (x: number) =>
  x.toLocaleString("fa-IR", { maximumFractionDigits: 1 });
const ratio = (a: number, b: number) => (b ? n((a * 100) / b) + "٪" : "—");
const groups = {
  trial: "آزمایشی",
  activated: "گزارش موفق",
  paid: "عضو سازمان خریدار",
  inactive: "راکد",
  suspended: "مسدود",
  excluded: "داخلی یا تست",
  failed: "اجرای ناموفق",
  period: "فعال در بازه",
};
const keys = typedKeys(groups);
function newestMonths(rows: GrowthRow[]) {
  const months = [...new Set(rows.map((r) => r.month))];
  months.sort((a, b) => b.localeCompare(a));
  return months;
}
function Cohorts({ rows }: { rows: GrowthRow[] }) {
  const months = newestMonths(rows);
  return (
    <section className="rounded-xl border border-base-300 p-3 sm:p-4 bg-base-100 min-w-0">
      <h2 className="font-bold">بازگشت به تفکیک ماه ثبت‌نام</h2>
      <p className="text-xs my-2">
        هفتهٔ اول روزهای ۷ تا ۱۳ پس از ثبت‌نام است. فقط دوره‌های کامل تا پایان
        بازه محاسبه می‌شوند. خط تیره یعنی هنوز دوره‌ای کامل نشده.
      </p>
      <p className="text-xs leading-6">
        هفتهٔ اول، دوم و چهارم از روزهای ۷، ۱۴ و ۲۸ پس از ثبت‌نام شروع می‌شوند.
        درصد بازگشت از میان کسانی محاسبه می‌شود که تا پایان بازه یک هفتهٔ کامل
        فرصت بازگشت داشته‌اند.
      </p>
      <AdminGrid
        title="بازگشت به تفکیک ماه ثبت‌نام"
        columns={[
          "ماه میلادی",
          "عضویت",
          "فعال‌سازی",
          "هفتهٔ ۱",
          "هفتهٔ ۲",
          "هفتهٔ ۴",
        ]}
      >
        <tbody>
          {months.map((m) => {
            const list = rows.filter((r) => r.month === m);
            return (
              <AdminRow key={m}>
                <td dir="ltr">{m}</td>
                <td>{n(list.length)}</td>
                <td>
                  {ratio(list.filter((r) => r.activated).length, list.length)}
                </td>
                {[0, 1, 2].map((i) => {
                  const { base, back } = retention(list, i);
                  return (
                    <td key={i}>
                      {base ? ratio(back, base) : "هنوز کامل نشده"}{" "}
                      {base < list.length && base > 0 && (
                        <small className="block">
                          {n(list.length - base)} نفر در انتظار تکمیل هفته
                        </small>
                      )}
                      {base > 0 && (
                        <small>
                          ({n(back)} از {n(base)})
                        </small>
                      )}
                    </td>
                  );
                })}
              </AdminRow>
            );
          })}
        </tbody>
      </AdminGrid>
      {!rows.length && <p>کاربری با این فیلترها پیدا نشد.</p>}
    </section>
  );
}
function AccountTag({ row, refresh }: { row: GrowthRow; refresh: () => void }) {
  const [editing, set] = useState(false);
  const save = useMutation({
    mutationFn: (reason: string) =>
      changeExclusion({
        data: { uid: row.id, exclude: !row.excluded, reason },
      }),
    onSuccess: () => {
      set(false);
      refresh();
    },
  });
  if (row.internal) return <span className="text-xs">تیم مدیریت</span>;
  if (!editing)
    return (
      <button className="btn btn-xs btn-outline" onClick={() => set(true)}>
        {row.excluded ? "حذف برچسب تست" : "علامت‌گذاری تست"}
      </button>
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(formText(new FormData(e.currentTarget), "reason"));
      }}
      className="flex flex-wrap gap-2"
    >
      <input
        className="input input-sm"
        name="reason"
        placeholder="دلیل تغییر برچسب"
        minLength={3}
        maxLength={240}
        required
      />
      <button className="btn btn-sm btn-primary" disabled={save.isPending}>
        تأیید تغییر
      </button>
      <button type="button" className="btn btn-sm" onClick={() => set(false)}>
        انصراف
      </button>
      {save.isError && <span role="alert">ثبت نشد. دلیل را بررسی کنید.</span>}
    </form>
  );
}
export function Growth({
  data,
  account,
}: {
  data: Overview;
  account?: string;
}) {
  const facts = useQuery({
    queryKey: ["platform-admin-billing", account, "growth"],
    queryFn: () => getGrowth(),
    gcTime: 0,
    retry: false,
  });
  const [show, setShow] = useState(false),
    [month, setMonth] = useState(""),
    [plan, setPlan] = useState(""),
    [segment, setSegment] = useState("");
  if (facts.isError)
    return <p role="alert">آمار رشد دریافت نشد. دوباره به‌روزرسانی کنید.</p>;
  if (!facts.data) return <p role="status">در حال محاسبه رشد…</p>;
  const users = new Map(data.users.map((u) => [u.id, u]));
  const plans = new Map(data.workspaces.map((w) => [w.id, planLabel(w.plan)]));
  const all = growthModel(data.users, facts.data, data.range);
  const orgs = new Set<string>();
  const rows = all.filter(
    (r) =>
      (show || !r.excluded) &&
      (!month || month === r.month) &&
      (!plan ||
        users.get(r.id)?.workspaces.some((w) => plans.get(w.id) === plan)),
  );
  for (const r of rows)
    for (const w of users.get(r.id)?.workspaces ?? [])
      if (!plan || plans.get(w.id) === plan) orgs.add(w.id);
  const hours = rows.flatMap((r) => (r.hours === null ? [] : [r.hours]));
  hours.sort((a, b) => a - b);
  const mid = Math.floor(hours.length / 2);
  const metrics = [
    ["کاربران", n(rows.length)],
    ["فعال در بازه", n(rows.filter((r) => r.period).length)],
    ["فعال ۷ روزه", n(rows.filter((r) => r.weekly).length)],
    ["فعال ۳۰ روزه", n(rows.filter((r) => r.active).length)],
    ["نرخ فعال‌سازی", ratio(hours.length, rows.length)],
    [
      "میانه تا اولین گزارش",
      hours.length
        ? n((hours[mid] + hours[Math.floor((hours.length - 1) / 2)]) / 2) +
          " ساعت"
        : "—",
    ],
    ["اولین گزارش در بازه", n(rows.filter((r) => r.firstInRange).length)],
    [
      "اولین خرید سازمان در بازه",
      n(firstPayments(facts.data, orgs, data.range)),
    ],
  ];
  const selected = keys.find((k) => k === segment);
  return (
    <section className="space-y-4">
      <div className="flex items-center flex-wrap gap-3 rounded-2xl border border-base-300 bg-base-100 p-3 max-sm:[&>.select]:w-full">
        <select
          className="select w-auto"
          aria-label="ماه ثبت‌نام"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
        >
          <option value="">همهٔ ماه‌های ثبت‌نام</option>
          {newestMonths(all).map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <select
          className="select w-auto"
          aria-label="روش پرداخت"
          value={plan}
          onChange={(e) => setPlan(e.target.value)}
        >
          <option value="">همهٔ روش‌های پرداخت</option>
          {[...new Set(plans.values())].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <label className="flex gap-2 items-center text-sm">
          <input
            type="checkbox"
            className="checkbox checkbox-sm"
            checked={show}
            onChange={(e) => setShow(e.target.checked)}
          />
          احتساب تیم و حساب‌های تست ({n(all.filter((r) => r.excluded).length)})
        </label>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {metrics.map(([label, value]) => (
          <div
            key={label}
            className="p-4 rounded-xl bg-base-100 border border-base-300"
          >
            <div className="text-xs">{label}</div>
            <strong className="block text-xl mt-2">{value}</strong>
          </div>
        ))}
      </div>
      <details className="text-sm leading-7">
        <summary className="cursor-pointer">
          روش محاسبه و محدودیت داده‌ها
        </summary>
        <p>
          فعالیت شامل ورود، ثبت دامنه، اتصال گوگل، مصرف منتسب به کاربر یا گزارش
          موفق اوست. ثبت‌نام به‌تنهایی و اجرای سیستمی حساب نمی‌شوند. قبل از شروع
          ثبت روزانه، فقط سوابق باقی‌مانده در دسترس است و بازگشت ممکن است کمتر
          دیده شود.
        </p>
        <p>
          فعال‌سازی با اولین ممیزی موفق دارای صفحه، گزارش سرچ کنسول دارای داده
          یا رتبهٔ موفق منتسب به فرد محاسبه می‌شود. بازه برای فعالیت و اولین
          خرید و گزارش است. شاخص‌های تجمعی و دوره‌های ۷ و ۳۰ روزه تا پایان بازه
          هستند. عضویت، وضعیت حساب و پلن فعلی‌اند. خرید از درگاه در سطح سازمان
          محاسبه می‌شود.
        </p>
        <p>
          آزمایشی یعنی عضو جدید ۳۰ روز اخیر بدون خرید سازمان و گزارش موفق. راکد
          یعنی گذشت ۳۰ روز بدون فعالیت اخیر. گروه‌ها می‌توانند هم‌پوشانی داشته
          باشند.
        </p>
      </details>
      <Cohorts rows={rows} />
      <h2 className="font-bold">گروه‌های کاربران</h2>
      <div className="flex flex-wrap gap-2">
        {["", ...keys].map((k) => {
          const key = keys.find((i) => i === k);
          return (
            <button
              key={k}
              className={
                "btn btn-sm " + (segment === k ? "btn-primary" : "btn-ghost")
              }
              onClick={() => setSegment(k)}
            >
              {key ? groups[key] : "همه"} ·{" "}
              {n(key ? rows.filter((r) => r[key]).length : rows.length)}
            </button>
          );
        })}
      </div>
      <div className="divide-y divide-base-300 rounded-2xl border border-base-300 bg-base-100 px-3">
        {rows
          .filter((r) => !selected || r[selected])
          .map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap items-center gap-3 py-3 text-sm max-sm:[&>a]:w-full"
            >
              <a
                className="link link-primary"
                href={"/admin/users/" + encodeURIComponent(r.id)}
              >
                <bdi>{users.get(r.id)?.email}</bdi>
              </a>
              <span className="flex-1">
                {keys
                  .filter((k) => r[k])
                  .map((k) => groups[k])
                  .join(" · ") || "—"}
              </span>
              <AccountTag row={r} refresh={() => void facts.refetch()} />
            </div>
          ))}
      </div>
    </section>
  );
}
