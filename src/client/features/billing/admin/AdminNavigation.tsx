import { useState, useRef, useEffect, type ReactNode } from "react";
import { WalletAlert } from "./WalletAlert";
import {
  ChartNoAxesCombined,
  HeartPulse,
  Menu,
  X,
  RefreshCw,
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
  ["admin-health", "سلامت مشتریان", HeartPulse],
  ["admin-growth", "رشد کاربران", ChartNoAxesCombined],
  ["admin-projects", "پروژه‌ها", Globe],
  ["admin-payments", "شارژها", Receipt],
  ["admin-usage", "مصرف", History],
  ["admin-report", "گزارش", ChartColumn],
  ["admin-api", "سرویس‌ها", Plug],
  ["admin-history", "تاریخچهٔ مدیریت", History],
  ["admin-skills", "مهارت‌ها", BookOpen],
] as const;

const groups = [
  ["حساب‌ها", ["admin-users", "admin-organizations", "admin-projects"]],
  [
    "امور مالی",
    [
      "admin-accounts",
      "admin-reconciliation",
      "admin-payments",
      "admin-usage",
      "admin-report",
    ],
  ],
  ["تحلیل مشتریان", ["admin-health", "admin-growth"]],
  ["سامانه", ["admin-api", "admin-skills", "admin-history"]],
] as const;
type Section = (typeof tabs)[number][0];

function AdminNavigation({ active }: { active: Section }) {
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  return (
    <div
      className="admin-navigation"
      onKeyDown={(e) => {
        if (expanded && e.key === "Escape") {
          setExpanded(false);
          toggle.current?.focus();
        }
      }}
    >
      <button
        type="button"
        ref={toggle}
        aria-expanded={expanded}
        aria-controls="admin-sections"
        aria-label={expanded ? "بستن فهرست مدیریت" : "بخش‌های مدیریت"}
        title={expanded ? "بستن فهرست مدیریت" : "بخش‌های مدیریت"}
        className="admin-menu-toggle btn btn-square btn-sm bg-base-100 border-base-300"
        onClick={() => setExpanded(!expanded)}
      >
        {expanded ? (
          <X size={20} aria-hidden />
        ) : (
          <Menu size={20} aria-hidden />
        )}
      </button>
      <nav
        id="admin-sections"
        aria-label="بخش‌های پنل مدیریت"
        data-expanded={expanded}
      >
        {groups.map(([group, items]) => (
          <div key={group} className="admin-nav-group">
            <h2>{group}</h2>
            {items.map((key) => {
              const tab = tabs.find(([id]) => id === key);
              if (!tab) return null;
              const [id, label, Icon] = tab;
              return (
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
                  activeOptions={{ includeHash: true }}
                  aria-current={active === id ? "page" : undefined}
                  onClick={() => {
                    if (expanded) toggle.current?.focus();
                    setExpanded(false);
                  }}
                >
                  <Icon size={17} aria-hidden />
                  {label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
    </div>
  );
}

export function AdminWorkspace({
  active,
  account,
  title,
  updated,
  refreshing,
  onRefresh,
  children,
}: {
  active: Section;
  account?: string;
  title: string;
  updated?: string;
  refreshing: boolean;
  onRefresh: () => void;
  children: ReactNode;
}) {
  // A section hash must land above the toolbar, including during native hash navigation.
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const target = window.location.hash.slice(1);
    if (target === "admin-rate" || target.startsWith("workspace-")) {
      document.getElementById(target)?.scrollIntoView({ block: "start" });
    } else root.current?.parentElement?.scrollTo({ top: 0 });
  }, [active]);
  return (
    <main
      id={active}
      dir="rtl"
      ref={root}
      className="admin-layout"
      data-ph-mask=""
    >
      <AdminNavigation active={active} />
      <header className="admin-heading">
        <div className="min-w-0">
          <h1 className="text-lg font-bold sm:text-2xl">{title}</h1>
          {updated && (
            <p
              role="status"
              className="admin-updated mt-1 text-xs text-base-content/70"
            >
              {updated}
            </p>
          )}
        </div>
        <button
          type="button"
          aria-label="به‌روزرسانی"
          title="به‌روزرسانی"
          className="btn btn-sm bg-base-100 border-base-300 hover:text-primary"
          disabled={refreshing}
          onClick={onRefresh}
        >
          <RefreshCw
            aria-hidden
            size={17}
            className={refreshing ? "motion-safe:animate-spin" : ""}
          />
          <span className="hidden sm:inline">
            {refreshing ? "در حال دریافت…" : "به‌روزرسانی"}
          </span>
        </button>
      </header>
      <div className="admin-content min-w-0 space-y-4">
        <WalletAlert
          account={account}
          detail={active === "admin-reconciliation"}
        />
        {children}
      </div>
    </main>
  );
}
