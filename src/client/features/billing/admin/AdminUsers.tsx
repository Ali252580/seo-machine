import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, SearchX } from "lucide-react";
import type { DirectoryResult } from "@/server/billing/admin-directory";
import { staffRoles } from "@/shared/adminActions";
import { CustomerDetail } from "./CustomerDetail";
import { date, creditLabel } from "./format";
import { UserDetails } from "./UserDetails";
import { Stage } from "./CustomerHealth";
import { DirectoryTools, directoryURL } from "./DirectoryTools";
import { DirectoryIdentity, StatusLabel } from "./DirectoryIdentity";

type Props = {
  data: DirectoryResult;
  refreshWallet: () => void;
  tab: string;
  returnPage: number;
  account?: string;
};
const num = (n: number) => n.toLocaleString("fa-IR");
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <td role="cell">
      <span className="directory-caption" aria-hidden="true">
        {label}
      </span>
      <div>{children}</div>
    </td>
  );
}
function Head({ labels }: { labels: string[] }) {
  return (
    <thead role="rowgroup">
      <tr role="row">
        {labels.map((label) => (
          <th scope="col" role="columnheader" key={label}>
            {label}
          </th>
        ))}
      </tr>
    </thead>
  );
}
function FileLink({
  href,
  name,
  org = false,
}: {
  href: string;
  name: string;
  org?: boolean;
}) {
  return (
    <a
      className="directory-open"
      href={href}
      aria-label={(org ? "پروندهٔ سازمان " : "پروندهٔ کاربر ") + name}
    >
      {org ? "پروندهٔ سازمان" : "پروندهٔ کاربر"}
      <ChevronLeft size={16} aria-hidden />
    </a>
  );
}

function Organizations({ data }: { data: DirectoryResult }) {
  return (
    <table
      className="directory-records directory-orgs"
      aria-label="فهرست سازمان‌ها"
      role="table"
    >
      <Head
        labels={[
          "سازمان و ایمیل مالک",
          "اعضا",
          "پروژهٔ فعال",
          "موجودی اکانت",
          "مصرف سازمان",
          "عملیات",
        ]}
      />
      {data.workspaces.map((w) => {
        const href = directoryURL(data.directory, {}, w.id);
        return (
          <tbody key={w.id} role="rowgroup">
            <tr role="row" className="directory-row">
              <td role="cell">
                <DirectoryIdentity
                  name={w.name}
                  contact={w.ownerEmail}
                  href={href}
                  org
                />
              </td>
              <Field label="اعضا">{num(w.memberCount)}</Field>
              <Field label="پروژهٔ فعال">{num(w.projectCount)}</Field>
              <Field label="موجودی اکانت">
                <bdi dir="rtl" className="font-bold">
                  {creditLabel(w.balanceUsd, w.walletExists)}
                </bdi>
              </Field>
              <Field label="مصرف سازمان">
                <bdi dir="rtl">{creditLabel(w.usageUsd)}</bdi>
              </Field>
              <td role="cell">
                <div className="directory-actions">
                  <FileLink href={href} name={w.name} org />
                </div>
              </td>
            </tr>
          </tbody>
        );
      })}
    </table>
  );
}

function Users({ data, refreshWallet }: Pick<Props, "data" | "refreshWallet">) {
  const [openId, setOpenId] = useState<string | null>(null);
  const rows = {
    workspaceById: new Map(data.workspaces.map((w) => [w.id, w])),
    matchesWorkspace: () => true,
  };
  const sessions = new Map(data.sessions.map((s) => [s.id, s.at]));
  return (
    <table
      className="directory-records directory-people"
      aria-label="فهرست کاربران"
      role="table"
    >
      <Head
        labels={[
          "نام و ایمیل کاربر",
          "وضعیت و نقش",
          "سازمان و موجودی اکانت",
          "آخرین نشست",
          "مصرف شخصی",
          "عملیات",
        ]}
      />
      {data.users.map((u, index) => {
        const href = directoryURL(data.directory, {}, u.id);
        const session = sessions.get(u.id);
        const expanded = openId === u.id;
        const rowId = "customer-tools-" + index;
        return (
          <tbody key={u.id} data-expanded={expanded} role="rowgroup">
            <tr className="directory-row" role="row">
              <td role="cell">
                <DirectoryIdentity
                  name={u.name}
                  contact={u.email}
                  href={href}
                />
              </td>
              <Field label="وضعیت و نقش">
                <StatusLabel user={u} />
                <span className="directory-muted">
                  {staffRoles[u.liveRankAdmin ? "owner" : u.staffRole]}
                </span>
              </Field>
              <Field label="سازمان و موجودی اکانت">
                {!u.workspaces.length && (
                  <span className="directory-muted">بدون سازمان</span>
                )}
                {u.workspaces.map((w) => {
                  const wallet = rows.workspaceById.get(w.id);
                  return (
                    <a
                      key={w.id}
                      className="directory-organization"
                      href={"/admin/organizations/" + encodeURIComponent(w.id)}
                    >
                      <bdi>{w.name}</bdi>
                      {wallet ? (
                        <span className="directory-muted">
                          {num(wallet.projectCount)} پروژه ·{" "}
                          <bdi dir="rtl">
                            {creditLabel(
                              wallet.balanceUsd,
                              wallet.walletExists,
                            )}
                          </bdi>
                        </span>
                      ) : (
                        <span className="directory-muted">موجودی نامشخص</span>
                      )}
                    </a>
                  );
                })}
              </Field>
              <Field label="آخرین نشست">
                {session ? date(session) : "ثبت نشده"}
                <span className="directory-muted">
                  عضویت {date(u.createdAt)}
                </span>
              </Field>
              <Field label="مصرف شخصی">
                <bdi className="font-bold" dir="rtl">
                  {creditLabel(u.usageUsd)}
                </bdi>
                <span className="directory-muted">{num(u.calls)} درخواست</span>
              </Field>
              <td role="cell">
                <div className="directory-actions">
                  <FileLink name={u.name} href={href} />
                  <button
                    type="button"
                    aria-controls={rowId}
                    aria-expanded={expanded}
                    aria-label={
                      (expanded ? "بستن مدیریت سریع " : "مدیریت سریع ") + u.name
                    }
                    onClick={() => setOpenId(expanded ? null : u.id)}
                  >
                    مدیریت سریع{" "}
                    <ChevronDown
                      size={15}
                      aria-hidden
                      className={expanded ? "rotate-180" : ""}
                    />
                  </button>
                </div>
              </td>
            </tr>
            <tr
              id={rowId}
              hidden={!expanded}
              className="directory-quick"
              role="row"
            >
              <td colSpan={6} role="cell">
                <div className="flex flex-wrap gap-3 items-center p-3 sm:px-5 text-sm">
                  <strong>
                    مدیریت سریع <bdi>{u.name}</bdi>
                  </strong>
                  <Stage steps={u.milestones} />
                  <span>
                    آخرین مصرف در بازه ·{" "}
                    {u.lastUsageAt ? date(u.lastUsageAt) : "ثبت نشده"}
                  </span>
                </div>
                <UserDetails
                  account={u}
                  data={data}
                  rows={rows}
                  refreshWallet={refreshWallet}
                />
              </td>
            </tr>
          </tbody>
        );
      })}
    </table>
  );
}

export function AdminUsers({
  data,
  refreshWallet,
  tab,
  account,
  returnPage,
}: Props) {
  const { directory: d } = data;
  const org = d.view === "organizations";
  if (d.id)
    return (
      <CustomerDetail
        account={account}
        data={data}
        tab={tab}
        back={directoryURL(d, { page: String(returnPage) })}
        refreshWallet={refreshWallet}
      />
    );
  const filtered =
    !!d.q || d.group !== "all" || d.role !== "all" || d.status !== "all";
  return (
    <section
      aria-label={org ? "مدیریت سازمان‌ها" : "مدیریت کاربران"}
      className="admin-directory"
    >
      <DirectoryTools data={data} account={account} />
      {!d.total ? (
        <div className="directory-empty" role="status">
          <SearchX size={28} aria-hidden />
          <strong>
            {filtered
              ? "نتیجه‌ای با این فیلترها پیدا نشد."
              : org
                ? "هنوز سازمانی ثبت نشده است."
                : "هنوز کاربری ثبت نشده است."}
          </strong>
          {filtered && (
            <a className="btn btn-primary btn-soft" href={"/admin/" + d.view}>
              نمایش همهٔ {org ? "سازمان‌ها" : "کاربران"}
            </a>
          )}
        </div>
      ) : org ? (
        <Organizations data={data} />
      ) : (
        <Users data={data} refreshWallet={refreshWallet} />
      )}
      {d.pages > 1 && (
        <nav
          aria-label="صفحه‌بندی"
          className="flex flex-wrap justify-center items-center gap-3 border-t border-base-300 p-3"
        >
          {d.page > 1 && (
            <a
              className="btn btn-sm"
              href={directoryURL(d, { page: String(d.page - 1) })}
            >
              <ChevronRight size={16} aria-hidden />
              قبلی
            </a>
          )}
          صفحهٔ {num(d.page)} از {num(d.pages)}
          {d.page < d.pages && (
            <a
              className="btn btn-sm"
              href={directoryURL(d, { page: String(d.page + 1) })}
            >
              بعدی
              <ChevronLeft size={16} aria-hidden />
            </a>
          )}
        </nav>
      )}
    </section>
  );
}
