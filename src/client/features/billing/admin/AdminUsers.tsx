import { staffRoles } from "@/shared/adminActions";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { sort } from "remeda";
import { UserDetails, type DirectoryProps, type Account } from "./UserDetails";
import { date, usd } from "./format";
const num = (n: number) => n.toLocaleString("fa-IR");
const groups = [
  ["all", "همه"],
  ["used", "دارای مصرف"],
  ["unused", "بدون مصرف"],
  ["empty", "بدون پروژهٔ فعال"],
] as const;
const access = (u: Account) =>
  u.liveRankAdmin
    ? "admin"
    : u.blocked?.includes("account")
      ? "disabled"
      : "enabled";
const grid =
  "lg:grid lg:grid-cols-[minmax(0,1.6fr)_1fr_0.85fr_0.85fr_6rem] lg:items-center lg:gap-4";
export function AdminUsers(props: DirectoryProps) {
  const { data, rows } = props;
  const [group, setGroup] = useState("all");
  const [filter, setFilter] = useState("all");
  const [order, setOrder] = useState("new");
  const available = rows.visibleUsers.filter(
    (u) =>
      filter === "all" ||
      access(u) === filter ||
      (!u.liveRankAdmin && u.staffRole === filter),
  );
  const projects = (u: Account) =>
    u.workspaces.reduce(
      (n, w) => n + (rows.workspaceById.get(w.id)?.projectCount ?? 0),
      0,
    );
  const matches = (u: Account, key: string) =>
    key === "all" ||
    (key === "used"
      ? u.calls > 0
      : key === "unused"
        ? u.calls === 0
        : projects(u) === 0);
  const users = sort(
    available.filter((u) => matches(u, group)),
    (a, b) =>
      order === "cost"
        ? b.usageUsd - a.usageUsd
        : order === "name"
          ? a.name.localeCompare(b.name, "fa")
          : b.createdAt.localeCompare(a.createdAt),
  );
  return (
    <section
      id="admin-users"
      className="rounded-2xl border border-base-300 bg-base-100 shadow-sm"
      data-ph-mask
    >
      <header className="flex flex-wrap gap-3 justify-between items-center p-4">
        <div
          className="flex flex-wrap gap-1"
          role="group"
          aria-label="وضعیت کاربران"
        >
          {groups.map(([id, label]) => (
            <button
              type="button"
              className={
                "rounded-lg px-3 py-2 text-xs font-medium " +
                (id === group
                  ? "bg-primary/10 text-primary"
                  : "hover:bg-base-200")
              }
              key={id}
              onClick={() => setGroup(id)}
              aria-pressed={id === group}
            >
              {label}{" "}
              <span className="ms-1 tabular-nums">
                {num(available.filter((u) => matches(u, id)).length)}
              </span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            className="select select-sm w-auto"
            aria-label="فیلتر وضعیت حساب"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">همهٔ حساب‌ها</option>
            <option value="disabled">حساب غیرفعال</option>
            <option value="enabled">حساب فعال</option>
            <option value="support">پشتیبان</option>
            <option value="finance">مسئول مالی</option>
            <option value="admin">مدیر پلتفرم</option>
          </select>
          <select
            className="select select-sm w-auto"
            aria-label="مرتب‌سازی کاربران"
            value={order}
            onChange={(e) => setOrder(e.target.value)}
          >
            <option value="new">تازه‌ترین عضویت</option>
            <option value="cost">بیشترین مصرف</option>
            <option value="name">نام کاربر</option>
          </select>
        </div>
      </header>
      <div className="flex flex-wrap justify-between gap-2 px-5 pb-3 text-xs text-base-content/65">
        <span role="status">
          {num(users.length)} کاربر از {num(data.users.length)}
        </span>
        {data.range && (
          <span>
            بازهٔ مصرف از {date(data.range.from)} تا {date(data.range.to)}
          </span>
        )}
      </div>
      <div
        className={
          "hidden bg-base-200/60 px-5 py-3 text-xs text-base-content/70 " + grid
        }
      >
        <span>کاربر</span>
        <span>فضای کاری و پروژه</span>
        <span>مصرف شخصی</span>
        <span>وضعیت حساب</span>
        <span>عملیات</span>
      </div>
      {!users.length && (
        <p className="p-6 text-center text-sm text-base-content/60">
          کاربری با این مشخصات پیدا نشد.
        </p>
      )}
      {users.map((u) => (
        <details
          key={u.id}
          name="admin-user"
          className="group/user border-t border-base-200 open:border-primary/25"
        >
          <summary
            className={
              "grid grid-cols-2 gap-3 cursor-pointer list-none p-4 text-sm hover:bg-base-200/30 lg:px-5 " +
              grid
            }
          >
            <span className="col-span-2 lg:col-span-1 flex min-w-0 items-center gap-3">
              <span
                aria-hidden="true"
                className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 font-semibold text-primary"
              >
                {Array.from(u.name.trim() || u.email)[0]}
              </span>
              <span className="min-w-0">
                <bdi className="block font-semibold wrap-anywhere">
                  {u.name}{" "}
                  <span className="badge badge-sm">
                    {
                      staffRoles[
                        u.liveRankAdmin ? "owner" : (u.staffRole ?? "user")
                      ]
                    }
                  </span>
                </bdi>
                <span
                  dir="ltr"
                  className="block text-right text-xs text-base-content/70 break-all"
                >
                  {u.email}
                </span>
              </span>
            </span>
            <span className="text-xs leading-6">
              {num(u.workspaces.length)} فضای کاری
              <br />
              {num(projects(u))} پروژهٔ فعال
            </span>
            <span>
              <bdi dir="ltr" className="font-medium tabular-nums">
                {usd(u.usageUsd)}
              </bdi>
              <span className="block text-xs text-base-content/60">
                {num(u.calls)} درخواست
              </span>
            </span>
            <span className="flex gap-1 items-center">
              <span className="text-xs lg:hidden">حساب</span>
              <span
                className={
                  "badge badge-sm badge-soft " +
                  (u.liveRankAdmin
                    ? "badge-primary"
                    : u.blocked?.includes("account")
                      ? "badge-error"
                      : "badge-success")
                }
              >
                {u.liveRankAdmin
                  ? "فعال"
                  : u.blocked?.includes("account")
                    ? "غیرفعال"
                    : "فعال"}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-primary font-medium text-xs justify-self-end lg:justify-self-start">
              مدیریت{" "}
              <ChevronDown className="size-4 group-open/user:rotate-180" />
            </span>
          </summary>
          <UserDetails account={u} {...props} />
        </details>
      ))}
    </section>
  );
}
