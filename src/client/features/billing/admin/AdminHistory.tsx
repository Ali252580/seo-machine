import { WorkspaceTitle } from "@/client/components/WorkspaceTitle";
import { teamLabels } from "@/shared/teamAdmin";
import { statuses, categories } from "@/shared/customerOps";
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
  rate: "نرخ ریال",
  skill: "مهارت سئو",
};
const states: Record<string, string> = {
  ...staffRoles,
  guest: "مهمان",
  active: "نشست فعال",
  signed_out: "خارج شد",
  requested: "درخواست درون‌برنامه‌ای",
  revoked: "لغو شد",
  none: "بدون دسترسی",
  admin: "مدیر سازمان",
  member: "عضو",
  owner: staffRoles.owner,
  pending: "در انتظار",
  queued: "درخواست ثبت شد",
  new: "جدید",
  removed: "حذف عضویت",
  declined: "رد شد",
  canceled: "لغو شد",
  on: "فعال",
  off: "غیرفعال",
};
function duration(action: string, details: string | null) {
  if (
    !details ||
    (!action.startsWith("access:") && !action.startsWith("recovery:"))
  )
    return null;
  try {
    const parsed: unknown = JSON.parse(details);
    if (
      parsed &&
      typeof parsed === "object" &&
      action.startsWith("recovery:")
    ) {
      if ("domain" in parsed && typeof parsed.domain === "string")
        return parsed.domain;
      if ("count" in parsed && typeof parsed.count === "number")
        return parsed.count.toLocaleString("fa-IR") + " نشست";
    }
    if (
      parsed &&
      typeof parsed === "object" &&
      "until" in parsed &&
      typeof parsed.until === "string" &&
      Number.isFinite(Date.parse(parsed.until))
    )
      return "موقت تا " + new Date(parsed.until).toLocaleString("fa-IR");
  } catch {
    return null;
  }
  return null;
}
function teamSubject(action: string, details: string | null) {
  if (!action.startsWith("team:") || !details) return "";
  try {
    const parsed: unknown = JSON.parse(details);
    return parsed &&
      typeof parsed === "object" &&
      "subject" in parsed &&
      typeof parsed.subject === "string"
      ? parsed.subject
      : "";
  } catch {
    return "";
  }
}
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
  const rows = events
    .map((e) => ({
      ...e,
      label: e.action.startsWith("case:")
        ? "پیگیری پشتیبانی"
        : e.action.startsWith("limit:")
          ? "سقف مصرف"
          : (actions[e.action.replace(/^access:/, "")] ?? e.action),
      person: teamSubject(e.action, e.details),
      by: names.get(e.actor) ?? e.actor,
      subject: names.get(e.target) ?? e.target,
    }))
    .filter((e) =>
      [e.id, e.by, e.subject, e.person, e.reason, e.label]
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
      <p className="text-sm">حداکثر ۲۰۰ تغییر اخیر در بازهٔ انتخابی</p>
      <input
        aria-label="جست‌وجو در تغییرات"
        type="search"
        className="input w-full"
        placeholder="جست‌وجوی مدیر، مقصد، دلیل یا شناسه"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {!rows.length && <p>تغییری پیدا نشد.</p>}
      {rows.map((e) => (
        <article
          key={e.id}
          className="rounded-xl border border-base-300 bg-base-100 p-4 grid md:grid-cols-2 gap-2 text-sm leading-7 wrap-anywhere"
        >
          <strong>
            {e.label} · <bdi>{e.subject}</bdi>
          </strong>
          <time>{new Date(e.createdAt).toLocaleString("fa-IR")}</time>
          <div>
            از <bdi>{states[e.previous] ?? e.previous}</bdi> به{" "}
            <bdi>{states[e.result] ?? e.result}</bdi>{" "}
            <span className="text-info">{duration(e.action, e.details)}</span>
          </div>
          <div>
            ثبت‌کننده <bdi>{e.by}</bdi>
          </div>
          {e.person && (
            <div>
              مقصد عملیات <bdi>{names.get(e.person) ?? e.person}</bdi>
            </div>
          )}
          <p>{e.reason}</p>
          <details className="md:col-span-2 text-sm text-base-content/75">
            <summary className="text-primary w-fit">شناسهٔ تغییر</summary>
            <code dir="ltr" className="text-xs">
              {e.id}
            </code>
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
  const [search, setSearch] = useState("");
  const matches = (...fields: (string | null)[]) =>
    fields.join(" ").toLowerCase().includes(search.trim().toLowerCase());
  return (
    <main
      dir="rtl"
      data-ph-mask=""
      className="py-4 pb-20 md:p-5 space-y-4 text-sm leading-7 wrap-anywhere"
    >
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
              {c.cases.map((ticket, idx) => (
                <div className="badge badge-soft" key={idx}>
                  {
                    Object.entries(categories).find(
                      ([k]) => k === ticket.category,
                    )?.[1]
                  }{" "}
                  ·{" "}
                  {
                    Object.entries(statuses).find(
                      ([k]) => k === ticket.status,
                    )?.[1]
                  }
                </div>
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
          {data.wallets
            .filter((w) => matches(w.name, w.id))
            .map((w) => (
              <div
                key={w.id}
                className="rounded-xl border border-base-300 bg-base-100 p-4 space-y-2"
              >
                <strong>{w.name}</strong> · <bdi>{w.id}</bdi>
                <p>
                  موجودی {(w.balance ?? 0).toLocaleString("fa-IR")} · مصرف{" "}
                  {w.usage.toLocaleString("fa-IR")}
                </p>
                <WalletCreditForm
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
