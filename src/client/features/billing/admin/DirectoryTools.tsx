import { useId, useRef, useState, type ReactNode } from "react";
import type { DirectoryResult } from "@/server/billing/admin-directory";
import {
  Bookmark,
  CalendarDays,
  Download,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { date } from "./format";
import { SavedViews } from "./SavedViews";
import { DirectoryExport } from "./DirectoryExport";

const groups: Record<string, string> = {
  all: "همه",
  used: "دارای مصرف",
  unused: "بدون مصرف",
  empty: "بدون پروژهٔ فعال",
  setup: "بدون دامنه",
};
const roleLabels: Record<string, string> = {
  all: "همهٔ نقش‌ها",
  user: "کاربر عادی",
  admin: "مدیر پلتفرم",
  support: "پشتیبان",
  finance: "مسئول مالی",
};
const statusLabels: Record<string, string> = {
  all: "همهٔ وضعیت‌ها",
  enabled: "فعال",
  disabled: "غیرفعال",
  pending: "در انتظار تأیید ایمیل",
};
const orderLabels: Record<string, string> = {
  new: "تازه‌ترین عضویت",
  cost: "بیشترین مصرف",
  name: "نام",
  activity: "آخرین مصرف",
};
const num = (n: number) => n.toLocaleString("fa-IR");

function DirectoryDialog({
  kind,
  children,
}: {
  kind: "views" | "export";
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const views = kind === "views";
  const Icon = views ? Bookmark : Download;
  const title = views ? "نماهای ذخیره‌شده" : "خروجی آماری CSV";
  return (
    <>
      <button
        type="button"
        className="btn directory-tool"
        aria-haspopup="dialog"
        aria-label={title}
        title={title}
        onClick={() => ref.current?.showModal()}
      >
        <Icon size={17} aria-hidden />
        <span>{views ? "نماها" : "خروجی"}</span>
      </button>
      <dialog
        ref={ref}
        aria-labelledby={id}
        className="modal text-start"
        data-ph-mask=""
      >
        <div className="modal-box max-w-lg p-4 sm:p-6 leading-7">
          <header className="flex items-center gap-2 justify-between mb-3">
            <h2 id={id} className="flex gap-2 items-center font-bold text-base">
              <Icon size={19} aria-hidden />
              {title}
            </h2>
            <button
              type="button"
              className="btn btn-square btn-ghost"
              aria-label="بستن"
              onClick={() => ref.current?.close()}
            >
              <X size={19} aria-hidden />
            </button>
          </header>
          {children}
        </div>
        <form className="modal-backdrop" method="dialog">
          <button aria-label="بستن پنجره" tabIndex={-1}>
            بستن
          </button>
        </form>
      </dialog>
    </>
  );
}
type Filters = DirectoryResult["directory"];
export function directoryURL(
  d: Filters,
  patch: Record<string, string> = {},
  id?: string,
) {
  const { q, role, status, order, group, page } = d;
  const params = new URLSearchParams({
    q,
    role,
    status,
    order,
    group,
    page: String(page),
    ...patch,
  });
  return (
    "/admin/" + d.view + (id ? "/" + encodeURIComponent(id) : "") + "?" + params
  );
}
function options(labels: Record<string, string>, org = false) {
  return Object.entries(labels)
    .filter(([key]) => !org || key !== "activity")
    .map(([value, label]) => (
      <option key={value} value={value}>
        {label}
      </option>
    ));
}
function DirectoryFilters({ d, open }: { d: Filters; open: boolean }) {
  const org = d.view === "organizations";
  return (
    <div id="directory-options" hidden={!open}>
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
              {options(statusLabels)}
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
              {options(roleLabels)}
            </select>
          </label>
        </>
      )}
      <label>
        مرتب‌سازی
        <select
          name="order"
          aria-label="مرتب‌سازی"
          defaultValue={d.order}
          className="select w-full"
        >
          {options(orderLabels, org)}
        </select>
      </label>
      <button className="btn btn-primary" type="submit">
        اعمال فیلتر
      </button>
    </div>
  );
}

export function DirectoryTools({
  data,
  account,
}: {
  data: DirectoryResult;
  account?: string;
}) {
  const { directory: d, range } = data;
  const org = d.view === "organizations";
  const [expanded, setExpanded] = useState(false);
  const filters = [
    !org && d.status !== "all" && statusLabels[d.status],
    !org && d.role !== "all" && roleLabels[d.role],
    d.order !== "new" && orderLabels[d.order],
  ].filter(Boolean);
  const filtered = filters.length > 0 || d.q || (!org && d.group !== "all");
  return (
    <>
      <div className="directory-toolbar">
        <form
          method="get"
          action={"/admin/" + d.view}
          role="search"
          className="directory-search"
        >
          <div className="directory-query">
            <input
              name="q"
              type="search"
              autoComplete="off"
              maxLength={256}
              aria-label="جست‌وجو"
              placeholder={
                org ? "نام سازمان، مالک یا دامنه" : "نام، ایمیل، دامنه یا شناسه"
              }
              defaultValue={d.q}
              className="input w-full"
            />
            <button
              className="btn btn-primary"
              type="submit"
              aria-label="جست‌وجو"
              title="جست‌وجو"
            >
              <Search size={17} aria-hidden />
              <span>جست‌وجو</span>
            </button>
          </div>
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls="directory-options"
            className="btn directory-tool"
            onClick={() => setExpanded(!expanded)}
          >
            <SlidersHorizontal size={17} aria-hidden />
            <span>فیلترها</span>
            {filters.length > 0 && <strong>{num(filters.length)}</strong>}
          </button>
          <DirectoryFilters d={d} open={expanded} />
        </form>
        <DirectoryDialog kind="views">
          <SavedViews filters={d} account={account} />
        </DirectoryDialog>
        <DirectoryDialog kind="export">
          <DirectoryExport data={data} />
        </DirectoryDialog>
        {filtered && (
          <div className="directory-applied">
            {d.q && (
              <span>
                جست‌وجوی «<bdi>{d.q}</bdi>»
              </span>
            )}
            {filters.map((label) => (
              <span key={String(label)}>{label}</span>
            ))}
            <a
              href={"/admin/" + d.view}
              className="inline-flex items-center gap-1 text-primary font-medium"
            >
              <X size={15} aria-hidden />
              پاک کردن فیلترها
            </a>
          </div>
        )}
      </div>
      {!org && (
        <nav aria-label="وضعیت کاربران" className="directory-groups">
          {Object.entries(d.counts).map(([key, total]) => (
            <a
              key={key}
              href={directoryURL(d, { group: key, page: "1" })}
              aria-current={key === d.group ? "page" : undefined}
            >
              {groups[key]}
              <strong>{num(total)}</strong>
            </a>
          ))}
          <select
            aria-label="گروه کاربران"
            className="select"
            value={d.group}
            onChange={(e) =>
              window.location.assign(
                directoryURL(d, { group: e.target.value, page: "1" }),
              )
            }
          >
            {Object.entries(d.counts).map(([key, total]) => (
              <option value={key} key={key}>
                {key === "all" ? "همهٔ کاربران" : groups[key]} ({num(total)})
              </option>
            ))}
          </select>
        </nav>
      )}
      <div className="directory-summary">
        <strong role="status">
          {num(d.total)} {org ? "سازمان" : "کاربر"}
        </strong>
        <span>
          <CalendarDays size={15} aria-hidden />
          مصرف از {date(range.from)} تا {date(range.to)}
        </span>
      </div>
    </>
  );
}
