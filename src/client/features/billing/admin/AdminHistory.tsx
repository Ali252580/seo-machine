import { eventValue, quotaAction, HistoryChange } from "./HistoryChange";
import { duration, teamSubject } from "./historyDetails";
import { FinanceReview } from "./FinanceControls";
import { WorkspaceTitle } from "@/client/components/WorkspaceTitle";
import { teamLabels } from "@/shared/teamAdmin";
import { changeTicket } from "@/serverFunctions/customerOps";
import { saveRows } from "./paymentExport";
import {
  ticketTarget,
  ticketSchema,
  statuses,
  categories,
} from "@/shared/customerOps";
import { HealthInfo } from "./CustomerHealth";
import { useState } from "react";
import type { AdminBillingOverview } from "@/server/billing/admin-overview";
import type { StaffView } from "@/server/billing/staff-view";
import { staffRoles } from "@/shared/adminActions";
import { featureLabels } from "@/shared/accountAccess";
import { WalletCreditForm } from "./WalletCreditForm";
const actions: Record<string, string> = {
  ...featureLabels,
  "recovery:logout": "خروج از نشست‌های برنامه",
  "recovery:reconnect": "درخواست اتصال مجدد",
  "team:share": "دسترسی مهمان پروژه",
  "team:revoke": "لغو دسترسی مهمان",
  ...Object.fromEntries(
    Object.entries(teamLabels).map(([k, v]) => ["team:" + k, v]),
  ),
  "export:users": "خروجی آماری کاربران",
  "export:organizations": "خروجی آماری سازمان‌ها",
  internal: "حساب داخلی یا تست",
  account: "حساب",
  "speed-quota": "سهمیهٔ PageSpeed",
  "live-rank": "ردیابی رتبه زنده",
  role: "نقش پلتفرم",
  credit: "شارژ دستی (اعتبار)",
  dual_approval: "سقف تأیید مالی",
  reversal: "برگشت اعتبار",
  reversal_request: "درخواست برگشت",
  reversal_reject: "رد درخواست برگشت",
  wallet_check_failed: "خطای بررسی کیف پول",
  alert: "پیگیری هشدار",
  credit_request: "درخواست شارژ",
  credit_rejected: "رد درخواست شارژ",
  "visibility:profile": "ثبت اطلاعات برند",
  "visibility:artifact": "ساخت فایل معرفی سایت",
  "visibility:export": "دریافت خروجی معرفی سایت",
  "visibility:audit": "بررسی حضور در هوش مصنوعی",
  "speed:quota": "سهمیهٔ بررسی سرعت",
  rate: "نرخ ریال",
  skill: "مهارت سئو",
};
export function AdminHistory({
  embedded = true,
  events,
  names,
}: {
  embedded?: boolean;
  events: AdminBillingOverview["events"];
  names: Map<string, string>;
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const rows = events
    .map((e) => ({
      ...e,
      label: e.action.startsWith("case:")
        ? "پیگیری پشتیبانی"
        : e.action.startsWith("limit:")
          ? "سقف مصرف"
          : (actions[e.action.replace(/^access:/, "")] ?? e.action),
      visibility: e.action.startsWith("visibility:"),
      person: teamSubject(e.action, e.details),
      by: names.get(e.actor) ?? e.actor,
      subject: quotaAction(e.action)
        ? "کل سامانه"
        : e.action === "rate"
          ? "نرخ تبدیل دلار"
          : e.action === "dual_approval"
            ? "شارژ اکانت"
            : (names.get(e.target) ??
              (e.action.startsWith("visibility:")
                ? "پروژهٔ بایگانی‌شده یا نامشخص"
                : e.target)),
      before: eventValue(e.action, e.previous),
      after: eventValue(e.action, e.result),
    }))
    .filter((e) =>
      [
        e.id,
        e.actor,
        e.action,
        e.target,
        e.result,
        e.before,
        e.after,
        e.by,
        e.subject,
        e.person,
        e.reason,
        e.label,
      ]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    );
  return (
    <section
      id={embedded ? "admin-history" : undefined}
      className="space-y-3"
      data-ph-mask=""
    >
      <h2 className="font-bold text-base">تغییرات ثبت‌شده</h2>
      <p className="text-sm">
        {rows.length.toLocaleString("fa")} تغییر در بازهٔ انتخابی · ساعت تهران
      </p>
      {!embedded && (
        <button
          type="button"
          className="btn btn-sm"
          disabled={!rows.length}
          onClick={() =>
            saveRows("changes.csv", [
              [
                "شناسه",
                "زمان UTC",
                "مدیر",
                "تغییر",
                "مقصد",
                "شناسه مقصد",
                "قبل",
                "بعد",
                "دلیل",
              ],
              ...rows.map((e) => [
                e.id,
                e.createdAt,
                e.by,
                e.label,
                e.subject,
                e.target,
                e.before,
                e.after,
                e.visibility ? "معرفی سایت به هوش مصنوعی" : e.reason,
              ]),
            ])
          }
        >
          خروجی تغییرات فیلترشده
        </button>
      )}
      {rows.length > 25 && (
        <div className="flex items-center gap-2">
          <button
            className="btn btn-sm"
            disabled={!page}
            onClick={() => setPage(page - 1)}
          >
            قبلی
          </button>
          {(page + 1).toLocaleString("fa")}
          <button
            className="btn btn-sm"
            disabled={(page + 1) * 25 >= rows.length}
            onClick={() => setPage(page + 1)}
          >
            بعدی
          </button>
        </div>
      )}
      <input
        aria-label="جست‌وجو در تغییرات"
        type="search"
        className="input w-full"
        placeholder="جست‌وجوی مدیر، مقصد، دلیل یا شناسه"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setPage(0);
        }}
      />
      {!rows.length && <p>تغییری پیدا نشد.</p>}
      {rows.slice(page * 25, page * 25 + 25).map((e) => (
        <article
          key={e.id}
          className="rounded-xl border border-base-300 bg-base-100 p-4 grid md:grid-cols-2 gap-2 text-sm leading-7 wrap-anywhere"
        >
          <strong>
            {e.label} · <bdi>{e.subject}</bdi>
            {names.has(e.target) && (
              <>
                {" "}
                · <bdi>{e.target.slice(-8)}</bdi>
              </>
            )}
          </strong>
          <time>
            {new Date(e.createdAt).toLocaleString("fa-IR", {
              timeZone: "Asia/Tehran",
            })}
          </time>
          <HistoryChange
            action={e.action}
            before={e.before}
            after={e.after}
            duration={duration(e.action, e.details)}
          />
          <div>
            ثبت‌کننده <bdi>{e.by}</bdi>
          </div>
          {e.person && (
            <div>
              مقصد عملیات <bdi>{names.get(e.person) ?? e.person}</bdi>
            </div>
          )}
          {!e.visibility && <p>{e.reason}</p>}
          <details className="md:col-span-2 text-sm text-base-content/75">
            <summary className="text-primary w-fit">شناسهٔ تغییر</summary>
            <code dir="ltr" className="text-xs">
              {e.id}
            </code>
            {e.visibility && (
              <p>
                شناسهٔ ثبت در پروژه <bdi className="select-all">{e.result}</bdi>
              </p>
            )}
          </details>
        </article>
      ))}
    </section>
  );
}
export function StaffPanel({
  data,
  onSaved,
}: {
  data: StaffView;
  onSaved: () => void;
}) {
  const [ticketStatus, setTicketStatus] = useState("");
  const [search, setSearch] = useState("");
  const matches = (...fields: (string | null)[]) =>
    fields.join(" ").toLowerCase().includes(search.trim().toLowerCase());
  return (
    <main
      dir="rtl"
      data-ph-mask=""
      className="py-4 pb-20 md:p-5 space-y-4 text-sm leading-7 wrap-anywhere"
    >
      {ticketStatus && <p role="status">{ticketStatus}</p>}
      <WorkspaceTitle kind="admin" title={staffRoles[data.staff]} />
      <input
        className="input w-full max-w-xl"
        type="search"
        aria-label="جست‌وجو"
        placeholder="جست‌وجو"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {data.staff === "support" ? (
        data.customers
          .filter((c) => matches(c.email, c.name, c.workspace, c.domain))
          .map((c, i) => (
            <div
              className="rounded-xl border border-base-300 bg-base-100 p-4 space-y-2"
              key={i}
            >
              <strong>{c.name}</strong> · <bdi>{c.email}</bdi> ·{" "}
              {c.verified ? "ایمیل تأییدشده" : "ایمیل تأییدنشده"}
              <p>
                آخرین نشست ثبت‌شده{" "}
                {c.lastSession
                  ? new Date(c.lastSession).toLocaleString("fa-IR")
                  : "نامشخص"}
              </p>
              {c.cases.map((ticket) => (
                <form
                  key={ticket.id}
                  className="flex flex-wrap gap-2"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    const parsed = ticketSchema.safeParse({
                      ...ticket,
                      status: form.get("status"),
                      reason: form.get("reason"),
                    });
                    if (!parsed.success) {
                      setTicketStatus("وضعیت و یادداشت را بررسی کنید.");
                      return;
                    }
                    try {
                      await changeTicket({ data: parsed.data });
                      setTicketStatus("یادداشت و وضعیت ثبت شد.");
                      onSaved();
                    } catch {
                      setTicketStatus("ثبت نشد. وضعیت پرونده را تازه کنید.");
                    }
                  }}
                >
                  <span>
                    {
                      Object.entries(categories).find(
                        ([key]) => key === ticket.category,
                      )?.[1]
                    }{" "}
                    · {ticket.id.slice(-8)} · {ticketTarget(ticket)}
                  </span>
                  <select
                    name="status"
                    aria-label="وضعیت پرونده"
                    className="select select-sm"
                    defaultValue={ticket.status}
                  >
                    {Object.entries(statuses).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <input
                    name="reason"
                    aria-label="یادداشت داخلی"
                    className="input input-sm"
                    required
                    minLength={3}
                    maxLength={240}
                    placeholder="یادداشت داخلی"
                  />
                  <button type="submit" className="btn btn-sm">
                    ثبت پیگیری
                  </button>
                </form>
              ))}
              <p>
                {c.workspace} · <bdi>{c.domain}</bdi> ·{" "}
                {c.health ? <HealthInfo h={c.health} /> : "بدون پروژه"}
              </p>
            </div>
          ))
      ) : (
        <>
          <p>
            مصرف از {data.range.from} تا {data.range.to} به اعتبار
          </p>
          <FinanceReview data={data} />
          {data.wallets
            .filter((w) => matches(w.name, w.id))
            .map((w) => (
              <div
                key={w.id}
                className="rounded-xl border border-base-300 bg-base-100 p-4 space-y-2"
              >
                <strong>{w.name}</strong> · <bdi>{w.id}</bdi>
                <p>
                  موجودی {w.balance?.toLocaleString("fa-IR") ?? "ثبت نشده"} ·
                  مصرف {w.usage.toLocaleString("fa-IR")}
                </p>
                <WalletCreditForm
                  walletExists={w.balance != null}
                  organizationId={w.id}
                  organizationName={w.name}
                  rate={data.rate}
                  expectedBalance={w.balance ?? 0}
                  onSaved={onSaved}
                />
              </div>
            ))}
          <AdminHistory
            events={data.events}
            names={new Map(data.wallets.map((w) => [w.id, w.name]))}
          />
        </>
      )}
    </main>
  );
}
