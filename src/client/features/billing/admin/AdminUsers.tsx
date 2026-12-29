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
      <form
        method="get"
        action={base}
        className="rounded-2xl bg-base-100 border border-base-300 p-4 flex gap-2 flex-wrap"
      >
        <input
          name="q"
          type="search"
          maxLength={256}
          aria-label="جست‌وجو"
          placeholder="نام، ایمیل، دامنه یا شناسهٔ کاربر، سازمان و پروژه"
          defaultValue={d.q}
          className="input flex-1 min-w-56"
        />
        {!org && (
          <>
            <input type="hidden" name="group" value={d.group} />
            <select
              name="status"
              aria-label="وضعیت حساب"
              defaultValue={d.status}
              className="select w-auto"
            >
              <option value="all">همهٔ وضعیت‌ها</option>
              <option value="enabled">فعال</option>
              <option value="disabled">غیرفعال</option>
              <option value="pending">در انتظار تأیید ایمیل</option>
            </select>
            <select
              name="role"
              aria-label="نقش پلتفرم"
              defaultValue={d.role}
              className="select w-auto"
            >
              <option value="all">همهٔ نقش‌ها</option>
              <option value="user">کاربر عادی</option>
              <option value="admin">مدیر پلتفرم</option>
              <option value="support">پشتیبان</option>
              <option value="finance">مسئول مالی</option>
            </select>
          </>
        )}
        <select
          name="order"
          defaultValue={d.order}
          aria-label="مرتب‌سازی"
          className="select w-auto"
        >
          <option value="new">تازه‌ترین عضویت</option>
          <option value="cost">بیشترین مصرف</option>
          <option value="name">نام</option>
          {!org && <option value="activity">آخرین مصرف</option>}
        </select>
        <button className="btn btn-primary" type="submit">
          اعمال فیلتر
        </button>
        <a className="btn btn-ghost" href={base}>
          پاک کردن
        </a>
      </form>
      <div className="grid gap-2 sm:grid-cols-2 items-start">
        <SavedViews filters={d} account={account} />
        <DirectoryExport data={data} />
      </div>
      {!org && (
        <nav aria-label="وضعیت کاربران" className="flex flex-wrap gap-2">
          {Object.entries(d.counts).map(([k, n]) => (
            <a
              key={k}
              className={
                "btn btn-sm " +
                (d.group === k ? "btn-primary btn-soft" : "btn-ghost")
              }
              href={url({ group: k, page: "1" })}
            >
              {Object.entries(groups).find(([key]) => key === k)?.[1]} ·{" "}
              {num(n)}
            </a>
          ))}
        </nav>
      )}
      <div className="flex justify-between gap-2 text-sm flex-wrap">
        <strong role="status">
          {num(d.total)} {org ? "سازمان" : "کاربر"}
        </strong>
        <span>
          بازهٔ مصرف از {date(data.range.from)} تا {date(data.range.to)}
        </span>
      </div>
      <div className="divide-y divide-base-200 rounded-2xl bg-base-100 border border-base-300 overflow-hidden">
        {!d.total && <p className="p-6">نتیجه‌ای با این فیلترها پیدا نشد.</p>}
        {org
          ? data.workspaces.map((w) => (
              <a
                key={w.id}
                className="grid gap-3 p-5 text-sm sm:grid-cols-4 hover:bg-base-200"
                href={base + "/" + encodeURIComponent(w.id) + "?" + query}
              >
                <div className="break-all">
                  <strong>{w.name}</strong>
                  <p>{w.ownerEmail ?? "مالک ثبت نشده"}</p>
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
                <strong className="text-primary">پروندهٔ سازمان ←</strong>
              </a>
            ))
          : data.users.map((u) => {
              const session = data.sessions.find((s) => s.id === u.id)?.at;
              const disabled = u.blocked.includes("account");
              return (
                <div key={u.id} className="p-4 space-y-3">
                  <div className="grid items-center gap-3 text-sm sm:grid-cols-2 lg:grid-cols-[1.4fr_1.2fr_1fr_1fr_auto]">
                    <div className="min-w-0">
                      <strong>{u.name}</strong>{" "}
                      <span className="badge badge-sm badge-ghost">
                        {staffRoles[u.liveRankAdmin ? "owner" : u.staffRole]}
                      </span>
                      <p className="text-xs break-all mt-1">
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
                            className="block link link-hover wrap-anywhere"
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
                    <div className="flex flex-wrap gap-2 items-center lg:flex-col">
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
                        className="btn btn-sm btn-outline btn-primary"
                        href={
                          base + "/" + encodeURIComponent(u.id) + "?" + query
                        }
                      >
                        پروندهٔ کاربر
                      </a>
                    </div>
                  </div>
                  <details name="admin-user">
                    <summary className="cursor-pointer text-xs font-medium text-primary">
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
        <nav className="flex justify-center gap-3 items-center">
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
