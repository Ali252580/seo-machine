import { useState } from "react";
import { SlidersHorizontal, ChevronLeft } from "lucide-react";
import { DirectoryExport } from "./DirectoryExport";
import { SavedViews } from "./SavedViews";
import { Stage } from "./CustomerHealth";
import type { DirectoryResult } from "@/server/billing/admin-directory";
import { staffRoles } from "@/shared/adminActions";
import { UserDetails } from "./UserDetails";
import { date, usd } from "./format";
import { CustomerDetail } from "./CustomerDetail";
const num = (n: number) => n.toLocaleString("fa-IR");
const groups = {
  all: "همه",
  used: "دارای مصرف",
  unused: "بدون مصرف",
  empty: "بدون پروژهٔ فعال",
  setup: "بدون دامنه",
};
export function AdminUsers({
  data,
  refreshWallet,
  tab,
  account,
}: {
  data: DirectoryResult;
  refreshWallet: () => void;
  tab: string;
  account?: string;
}) {
  const { directory: d } = data;
  const org = d.view === "organizations";
  const [expanded, setExpanded] = useState(false);
  const applied =
    Number(!org && d.role !== "all") +
    Number(!org && d.status !== "all") +
    Number(d.order !== "new");
  const base = "/admin/" + d.view;
  const query = new URLSearchParams({
    q: d.q,
    role: d.role,
    status: d.status,
    order: d.order,
    group: d.group,
    page: String(d.page),
  });
  const url = (patch: Record<string, string>) =>
    base +
    "?" +
    new URLSearchParams({ ...Object.fromEntries(query), ...patch });
  const rows = {
    workspaceById: new Map(data.workspaces.map((w) => [w.id, w])),
    matchesWorkspace: () => true,
  };
  if (d.id)
    return (
      <CustomerDetail
        account={account}
        data={data}
        tab={tab}
        back={base + "?" + query}
        refreshWallet={refreshWallet}
      />
    );
  return (
    <section id={"admin-" + d.view} className="space-y-4">
      <form method="get" action={base} className="admin-directory-form">
        <label className="admin-directory-search">
          جست‌وجوی {org ? "سازمان" : "کاربر"}
          <input
            name="q"
            type="search"
            maxLength={256}
            aria-label="جست‌وجو"
            placeholder="نام، ایمیل، دامنه یا شناسه"
            defaultValue={d.q}
            className="input w-full"
          />
        </label>
        <button
          className="btn btn-sm btn-outline admin-show-filters"
          type="button"
          aria-expanded={expanded}
          aria-controls="directory-options"
          onClick={() => setExpanded(!expanded)}
        >
          <SlidersHorizontal size={16} aria-hidden />
          {expanded ? "بستن فیلترها" : "فیلترها"}
          {applied > 0 ? " (" + num(applied) + ")" : ""}
        </button>
        <div id="directory-options" data-expanded={expanded}>
          {!org && (
            <>
              <input type="hidden" name="group" value={d.group} />
              <label>
                وضعیت حساب
                <select
                  name="status"
                  aria-label="وضعیت حساب"
                  defaultValue={d.status}
                  className="select w-full"
                >
                  <option value="all">همهٔ وضعیت‌ها</option>
                  <option value="enabled">فعال</option>
                  <option value="disabled">غیرفعال</option>
                  <option value="pending">در انتظار تأیید ایمیل</option>
                </select>
              </label>
              <label>
                نقش پلتفرم
                <select
                  name="role"
                  aria-label="نقش پلتفرم"
                  defaultValue={d.role}
                  className="select w-full"
                >
                  <option value="all">همهٔ نقش‌ها</option>
                  <option value="user">کاربر عادی</option>
                  <option value="admin">مدیر پلتفرم</option>
                  <option value="support">پشتیبان</option>
                  <option value="finance">مسئول مالی</option>
                </select>
              </label>
            </>
          )}
          <label>
            مرتب‌سازی
            <select
              name="order"
              defaultValue={d.order}
              aria-label="مرتب‌سازی"
              className="select w-full"
            >
              <option value="new">تازه‌ترین عضویت</option>
              <option value="cost">بیشترین مصرف</option>
              <option value="name">نام</option>
              {!org && <option value="activity">آخرین مصرف</option>}
            </select>
          </label>
        </div>
        <button className="btn btn-primary" type="submit">
          اعمال فیلتر
        </button>
        {(applied > 0 || d.q || (!org && d.group !== "all")) && (
          <a className="btn btn-ghost text-primary admin-clear" href={base}>
            پاک کردن فیلترها
          </a>
        )}
      </form>
      <div className="grid gap-2 grid-cols-2 items-start [&>details[open]]:col-span-full sm:[&>details[open]]:col-span-1">
        <SavedViews filters={d} account={account} />
        <DirectoryExport data={data} />
      </div>
      {!org && (
        <nav aria-label="وضعیت کاربران" className="admin-groups">
          {Object.entries(d.counts).map(([k, n]) => (
            <a
              key={k}
              aria-current={d.group === k ? "page" : undefined}
              href={url({ group: k, page: "1" })}
            >
              {Object.entries(groups).find(([key]) => key === k)?.[1]}{" "}
              <strong>{num(n)}</strong>
            </a>
          ))}
        </nav>
      )}
      <div className="flex items-center justify-between gap-x-3 gap-y-1 text-sm flex-wrap">
        <strong role="status">
          {num(d.total)} {org ? "سازمان" : "کاربر"}
        </strong>
        <span className="text-base-content/75">
          بازهٔ مصرف از {date(data.range.from)} تا {date(data.range.to)}
        </span>
      </div>
      <div className="divide-y divide-base-300 rounded-2xl bg-base-100 border border-base-300">
        {!d.total && <p className="p-6">نتیجه‌ای با این فیلترها پیدا نشد.</p>}
        {org
          ? data.workspaces.map((w) => (
              <a
                key={w.id}
                className="admin-org-row"
                href={base + "/" + encodeURIComponent(w.id) + "?" + query}
              >
                <div className="min-w-0">
                  <strong>{w.name}</strong>
                  <p className="text-sm text-base-content/75 mt-1">
                    <bdi>{w.ownerEmail ?? "مالک ثبت نشده"}</bdi>
                  </p>
                </div>
                <div>
                  {num(w.memberCount)} عضو · {num(w.projectCount)} پروژهٔ فعال
                </div>
                <div>
                  موجودی <bdi>{usd(w.balanceUsd)}</bdi>
                  <p>
                    مصرف <bdi>{usd(w.usageUsd)}</bdi>
                  </p>
                </div>
                <strong className="flex items-center gap-2 text-primary">
                  پروندهٔ سازمان <ChevronLeft size={16} aria-hidden />
                </strong>
              </a>
            ))
          : data.users.map((u) => {
              const session = data.sessions.find((s) => s.id === u.id)?.at;
              const disabled = u.blocked.includes("account");
              return (
                <div key={u.id} className="admin-user">
                  <div className="admin-user-row">
                    <div className="min-w-0">
                      <strong className="text-base font-bold">{u.name}</strong>{" "}
                      <span className="badge badge-sm badge-ghost">
                        {staffRoles[u.liveRankAdmin ? "owner" : u.staffRole]}
                      </span>
                      <p className="text-sm text-base-content/75 mt-1">
                        <bdi>{u.email}</bdi>
                      </p>
                      <Stage steps={u.milestones} />
                    </div>
                    <div className="text-xs space-y-1">
                      {!u.workspaces.length && "بدون سازمان"}
                      {u.workspaces.map((w) => {
                        const wallet = rows.workspaceById.get(w.id);
                        return (
                          <a
                            className="block link link-hover wrap-anywhere text-primary text-sm font-medium"
                            key={w.id}
                            href={
                              "/admin/organizations/" + encodeURIComponent(w.id)
                            }
                          >
                            {w.name} · {num(wallet?.projectCount ?? 0)} پروژه{" "}
                            <span className="block text-base-content/65">
                              موجودی سازمان{" "}
                              <bdi>{usd(wallet?.balanceUsd ?? 0)}</bdi>
                            </span>
                          </a>
                        );
                      })}
                    </div>
                    <div className="text-xs leading-6">
                      <p>عضویت {date(u.createdAt)}</p>
                      <p>آخرین نشست {session ? date(session) : "ثبت نشده"}</p>
                    </div>
                    <div className="text-xs leading-6">
                      <p>
                        مصرف شخصی <bdi>{usd(u.usageUsd)}</bdi>
                      </p>
                      <p>{num(u.calls)} درخواست</p>
                      {u.lastUsageAt && <p>آخرین مصرف {date(u.lastUsageAt)}</p>}
                    </div>
                    <div className="admin-user-status">
                      <span
                        className={
                          "badge badge-soft badge-sm " +
                          (disabled
                            ? "badge-error"
                            : u.emailVerified
                              ? "badge-success"
                              : "badge-warning")
                        }
                      >
                        {disabled
                          ? "غیرفعال"
                          : u.emailVerified
                            ? "فعال"
                            : "ایمیل تأییدنشده"}
                      </span>
                      <a
                        className="btn btn-sm btn-soft btn-primary"
                        href={
                          base + "/" + encodeURIComponent(u.id) + "?" + query
                        }
                      >
                        پروندهٔ کاربر
                      </a>
                    </div>
                  </div>
                  <details name="admin-user">
                    <summary className="cursor-pointer text-sm font-medium text-primary">
                      مدیریت سریع
                    </summary>
                    <UserDetails
                      account={u}
                      data={data}
                      rows={rows}
                      refreshWallet={refreshWallet}
                    />
                  </details>
                </div>
              );
            })}
      </div>
      {d.pages > 1 && (
        <nav
          aria-label="صفحه‌بندی"
          className="flex flex-wrap justify-center gap-3 items-center"
        >
          {d.page > 1 && (
            <a className="btn btn-sm" href={url({ page: String(d.page - 1) })}>
              قبلی
            </a>
          )}
          صفحهٔ {num(d.page)} از {num(d.pages)}
          {d.page < d.pages && (
            <a className="btn btn-sm" href={url({ page: String(d.page + 1) })}>
              بعدی
            </a>
          )}
        </nav>
      )}
    </section>
  );
}
