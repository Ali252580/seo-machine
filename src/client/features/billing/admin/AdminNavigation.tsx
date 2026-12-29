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
  return (
    <>
      {" "}
      <nav
        aria-label="بخش‌های پنل مدیریت"
        className="flex flex-wrap gap-1 rounded-xl border border-base-300 bg-base-100 p-2 text-sm"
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
            className="inline-flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-base-200 aria-[current=page]:bg-primary aria-[current=page]:text-primary-content"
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
