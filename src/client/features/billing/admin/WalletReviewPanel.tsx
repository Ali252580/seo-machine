import { AdminRow, AdminGrid } from "./AdminTable";
import { sort } from "remeda";
import { useState } from "react";
import type { WalletReview } from "@/server/billing/wallet-review";
type Row = WalletReview["reconciliation"][number];
const fmt = (n: number | null | undefined) =>
  n == null ? "—" : n.toLocaleString("fa-IR");
const normalize = (s: string) =>
  s.trim().replaceAll("ي", "ی").replaceAll("ك", "ک").toLowerCase();
const labels = {
  all: "همهٔ سازمان‌ها",
  mismatch: "دارای اختلاف",
  unknown: "نیازمند بررسی",
  missing: "بدون کیف پول",
  match: "مطابق",
};
type Group = keyof typeof labels;
function status(row: Row) {
  if (!row.ledger) return "missing";
  if (row.ledger.difference === null) return "unknown";
  return row.ledger.difference === 0 ? "match" : "mismatch";
}
const priority = { mismatch: 0, unknown: 1, missing: 2, match: 3 };
const groups: Group[] = ["all", "mismatch", "unknown", "missing", "match"];
function describe(row: Row) {
  const l = row.ledger;
  if (!l) return labels.missing;
  if (l.difference === null) return "سابقهٔ ناکافی";
  if (l.difference !== 0) return l.difference < 0 ? "کسری" : "مازاد";
  if (l.source === "standard") return "مطابق با پیش‌فرض";
  if (l.source === "debit") return "مطابق با برآورد";
  return labels.match;
}
function WalletRow({ row }: { row: Row }) {
  const l = row.ledger;
  const state = status(row);
  const mismatch = state === "mismatch";
  return (
    <AdminRow className={mismatch ? "bg-error/5" : ""}>
      <td className="whitespace-normal">
        <a
          className="link link-primary font-bold"
          href={
            "/admin/organizations/" + encodeURIComponent(row.id) + "?tab=usage"
          }
        >
          {row.name}
        </a>
        {row.members.map((person) => (
          <div key={person.id} className="text-xs mt-1 break-words">
            <bdi>{person.name}</bdi> · <bdi dir="ltr">{person.email}</bdi>
          </div>
        ))}
        {!row.members.length && <div>بدون عضو</div>}
      </td>
      <td>
        <span
          className={
            "badge whitespace-nowrap " +
            (mismatch
              ? "badge-error"
              : state === "match"
                ? "badge-success"
                : state === "unknown"
                  ? "badge-warning"
                  : "badge-ghost")
          }
        >
          {describe(row)}
        </span>
      </td>
      <td className={mismatch ? "font-bold text-error" : ""}>
        <bdi dir="ltr">
          {l?.difference != null && l.difference > 0 ? "+" : ""}
          {fmt(l?.difference)}
        </bdi>
      </td>
      <td className="font-bold">{fmt(l?.balance)}</td>
      <td>
        <bdi>{fmt(l?.expected)}</bdi>
      </td>
      <td>{fmt(l?.opening)}</td>
      <td>{fmt(l?.credits)}</td>
      <td>{fmt(l?.debits)}</td>
    </AdminRow>
  );
}
export function WalletReviewPanel({
  data,
  stale,
}: {
  data: WalletReview;
  stale: boolean;
}) {
  const [group, setGroup] = useState<Group>("all");
  const [q, setQ] = useState("");
  const search = normalize(q);
  const matches = (p: WalletReview["unassigned"][number]) =>
    normalize(p.name + " " + p.email).includes(search);
  const rows = data.reconciliation.filter(
    (row) => normalize(row.name).includes(search) || row.members.some(matches),
  );
  const counts = {
    all: rows.length,
    mismatch: 0,
    unknown: 0,
    match: 0,
    missing: 0,
  };
  for (const row of rows) counts[status(row)]++;
  const visible = sort(
    rows.filter((row) => group === "all" || status(row) === group),
    (a, b) =>
      priority[status(a)] - priority[status(b)] ||
      Math.abs(b.ledger?.difference ?? 0) -
        Math.abs(a.ledger?.difference ?? 0) ||
      a.name.localeCompare(b.name, "fa"),
  );
  const other = data.unassigned.filter(matches);
  return (
    <section id="admin-reconciliation" className="space-y-4 min-w-0">
      {stale && (
        <p role="alert" className="alert alert-warning">
          به‌روزرسانی انجام نشد. آخرین گزارش دریافتی را می‌بینید.
        </p>
      )}
      <div className="space-y-3 rounded-2xl border border-base-300 bg-base-100 p-3 sm:p-4">
        <p className="text-sm leading-7">
          هر کیف پول مشترک یک بار نمایش داده می‌شود. مبالغ به اعتبار و برای کل
          سوابق سازمان هستند.
        </p>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="جست‌وجوی سازمان، کاربر یا ایمیل"
          placeholder="جست‌وجوی سازمان، کاربر یا ایمیل"
          className="input input-bordered w-full max-w-md"
        />
        <div
          className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap max-sm:[&>button:first-child]:col-span-2"
          role="group"
          aria-label="فیلتر وضعیت تطبیق"
        >
          {groups.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={key === group}
              onClick={() => setGroup(key)}
              className={
                "btn btn-sm " +
                (key === "mismatch" && counts.mismatch
                  ? "btn-error "
                  : "btn-primary ") +
                (key === group
                  ? "btn-soft border-current"
                  : "btn-ghost text-base-content/75")
              }
            >
              {labels[key]} <span>{fmt(counts[key])}</span>
            </button>
          ))}
        </div>
        <p role="status" className="text-sm font-medium">
          {fmt(visible.length)} سازمان از {fmt(rows.length)} نتیجه
        </p>
      </div>
      <div className="admin-table">
        <AdminGrid
          title="تطبیق کیف پول سازمان‌ها"
          columns={[
            "سازمان و کاربران",
            "وضعیت",
            "اختلاف",
            "موجودی فعلی",
            "ماندهٔ محاسبه‌شده",
            "ماندهٔ شروع",
            "شارژ",
            "مصرف",
          ]}
        >
          <tbody>
            {visible.map((row) => (
              <WalletRow key={row.id} row={row} />
            ))}
          </tbody>
        </AdminGrid>
        {!visible.length && (
          <p role="status" className="p-5 text-center">
            سازمانی با این فیلتر پیدا نشد.
          </p>
        )}
      </div>
      <p className="text-xs">
        اختلاف برابر است با موجودی فعلی منهای ماندهٔ محاسبه‌شده. برای دیدن مبنای
        محاسبه، نام سازمان را انتخاب کنید.
      </p>
      {group === "all" && other.length > 0 && (
        <details className="rounded-xl border border-base-300 p-3">
          <summary className="cursor-pointer">
            کاربران بدون سازمان ({fmt(other.length)})
          </summary>
          {other.map((p) => (
            <p key={p.id}>
              <bdi>{p.name}</bdi> · <bdi>{p.email}</bdi>
            </p>
          ))}
        </details>
      )}
    </section>
  );
}
