import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { LiveRankSwitch } from "./LiveRankSwitch";
import { date, usd, money } from "./format";
import type { AdminBillingRows } from "./filterAdminBilling";
export function AdminUsers({
  rows,
  rate,
}: {
  rows: AdminBillingRows;
  rate: number | null;
}) {
  const { visibleUsers, workspaceById, matchesWorkspace } = rows;
  const [filter, setFilter] = useState("all");
  const users = visibleUsers.filter(
    (u) =>
      filter === "all" ||
      filter ===
        (u.liveRankAdmin
          ? "admin"
          : u.liveRankEnabled
            ? "enabled"
            : "disabled"),
  );
  return (
    <section
      id="admin-users"
      className="rounded-2xl border border-base-300 bg-base-100 shadow-sm"
      data-ph-mask
    >
      <header className="flex flex-wrap gap-3 justify-between items-center p-4">
        <h2 className="font-semibold">
          کاربران{" "}
          <span className="badge badge-sm badge-ghost">
            {users.length.toLocaleString("fa-IR")}
          </span>
        </h2>
        <select
          className="select select-sm w-auto"
          aria-label="فیلتر دسترسی ردیابی رتبه زنده"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="all">همهٔ دسترسی‌ها</option>
          <option value="disabled">ردیابی خاموش</option>
          <option value="enabled">ردیابی روشن</option>
          <option value="admin">مدیر پلتفرم</option>
        </select>
      </header>
      <div className="hidden lg:grid grid-cols-[1.4fr_1.2fr_0.7fr_1fr] items-center gap-4 bg-base-200/60 px-5 py-3 text-xs font-medium text-base-content/70">
        <span>کاربر و تاریخ عضویت</span>
        <span>فضای کاری و موجودی</span>
        <span>مصرف اعتبار</span>
        <span>
          ردیابی رتبه زنده{" "}
          <span className="badge badge-xs badge-warning badge-outline">
            آزمایشی
          </span>
        </span>
      </div>
      {!users.length && (
        <p
          role="status"
          className="p-6 text-center text-sm text-base-content/60"
        >
          کاربری پیدا نشد.
        </p>
      )}
      <ul>
        {users.map((row) => (
          <li
            key={row.id}
            className="grid gap-3 border-t border-base-200 p-4 text-sm hover:bg-base-200/30 sm:grid-cols-2 lg:grid-cols-[1.4fr_1.2fr_0.7fr_1fr] lg:items-center lg:gap-4 lg:px-5"
          >
            <div className="min-w-0 flex items-center gap-3">
              <span
                aria-hidden="true"
                className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 font-semibold text-primary"
              >
                {Array.from(row.name.trim() || row.email)[0]}
              </span>
              <div className="min-w-0">
                <div className="font-semibold break-words">{row.name}</div>
                <div
                  dir="ltr"
                  className="text-right text-xs text-base-content/70 break-all"
                >
                  {row.email}
                </div>
                <div className="mt-1 text-xs text-base-content/60">
                  عضویت {date(row.createdAt)}
                </div>
              </div>
            </div>
            <div className="min-w-0 break-words text-xs leading-6">
              <span className="lg:hidden text-base-content/60">
                فضای کاری و موجودی
              </span>
              {row.workspaces.length ? (
                <ul className="space-y-1">
                  {row.workspaces.map((workspace) => (
                    <li key={workspace.id}>
                      {matchesWorkspace(workspace.id) ? (
                        <Link
                          to="/admin/billing"
                          className="link link-hover text-primary"
                          hash={`workspace-${workspace.id}`}
                        >
                          {workspace.name} ·{" "}
                          {money(
                            workspaceById.get(workspace.id)!.balanceUsd,
                            rate,
                          )}
                        </Link>
                      ) : (
                        workspace.name
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                "—"
              )}
            </div>
            <div>
              <span className="lg:hidden text-xs text-base-content/60">
                مصرف اعتبار{" "}
              </span>
              <bdi dir="ltr" className="font-medium tabular-nums">
                {usd(row.usageUsd)}
              </bdi>
              <div className="text-xs text-base-content/60">
                {row.calls.toLocaleString("fa-IR")} درخواست
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs lg:hidden">
                ردیابی رتبه زنده (آزمایشی)
              </span>
              <LiveRankSwitch row={row} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
