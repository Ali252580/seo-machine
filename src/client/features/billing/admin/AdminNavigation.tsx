import { useState } from "react";
import { WalletAlert } from "./WalletAlert";
import {
  Users,
  Building2,
  Wallet,
  Scale,
  Globe,
  Receipt,
  ChartColumn,
  History,
  Plug,
  BookOpen,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
export const tabs = [
  ["admin-users", "کاربران", Users],
  ["admin-organizations", "سازمان‌ها", Building2],
  ["admin-accounts", "کیف پول", Wallet],
  ["admin-reconciliation", "تطبیق کیف پول‌ها", Scale],
  ["admin-health", "سلامت مشتریان", ChartColumn],
  ["admin-growth", "رشد کاربران", ChartColumn],
  ["admin-projects", "پروژه‌ها", Globe],
  ["admin-payments", "شارژها", Receipt],
  ["admin-usage", "مصرف", History],
  ["admin-report", "گزارش", ChartColumn],
  ["admin-api", "سرویس‌ها", Plug],
  ["admin-history", "تاریخچهٔ مدیریت", History],
  ["admin-skills", "مهارت‌ها", BookOpen],
] as const;
export function AdminNavigation({
  active,
  account,
}: {
  active: string;
  account?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <>
      <button
        type="button"
        className="btn bg-base-100 border-base-300 w-full justify-between min-h-11 md:hidden"
        aria-controls="admin-sections"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        {expanded
          ? "بستن فهرست مدیریت"
          : (tabs.find(([id]) => id === active)?.[1] ?? "انتخاب بخش مدیریت")}
        <span aria-hidden>{expanded ? "−" : "+"}</span>
      </button>
      <nav
        aria-label="بخش‌های پنل مدیریت"
        id="admin-sections"
        className={
          (expanded ? "grid" : "hidden") +
          " grid-cols-1 min-[390px]:grid-cols-2 md:flex flex-wrap gap-1 rounded-xl border border-base-300 bg-base-100 p-2 text-sm"
        }
      >
        {tabs.map(([id, label, Icon]) => (
          <Link
            key={id}
            to={
              id === "admin-users"
                ? "/admin/users"
                : id === "admin-organizations"
                  ? "/admin/organizations"
                  : "/admin/billing"
            }
            hash={id}
            hashScrollIntoView={false}
            aria-current={active === id ? "page" : undefined}
            onClick={() => setExpanded(false)}
            className="inline-flex items-center min-h-11 gap-2 min-w-0 wrap-anywhere rounded-lg px-2 py-2 hover:bg-base-200 aria-[current=page]:bg-primary aria-[current=page]:text-primary-content"
          >
            <Icon className="size-4" />
            {label}
          </Link>
        ))}
      </nav>
      <WalletAlert
        account={account}
        detail={active === "admin-reconciliation"}
      />
    </>
  );
}
