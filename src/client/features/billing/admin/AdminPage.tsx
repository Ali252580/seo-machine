import {
  AdminHistory,
  StaffPanel,
} from "@/client/features/billing/admin/AdminHistory";
import {
  WorkspaceTitle,
  headerAction,
} from "@/client/components/WorkspaceTitle";
import { WalletRateSettings } from "@/client/features/billing/WalletRateSettings";
import { AdminSeoSkills } from "@/client/features/billing/AdminSeoSkills";
import {
  Users,
  Building2,
  Wallet,
  Globe,
  Receipt,
  ChartColumn,
  History,
  Plug,
  BookOpen,
} from "lucide-react";
import { Link, useLocation } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { getAdminBillingOverview } from "@/client/features/billing/admin-queries";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { useSession } from "@/lib/auth-client";
import { isHostedClientAuthMode } from "@/lib/auth-mode";
import { AdminServices } from "@/client/features/billing/admin/AdminServices";
import {
  AdminBillingSummary,
  AdminBillingBreakdown,
} from "@/client/features/billing/admin/AdminBillingSummary";
import { AdminDirectory } from "@/client/features/billing/admin/AdminDirectory";
import { AdminLedger } from "@/client/features/billing/admin/AdminLedger";
import { filterAdminBilling } from "@/client/features/billing/admin/filterAdminBilling";

import { AdminUsers } from "./AdminUsers";

const tabs = [
  ["admin-users", "کاربران", Users],
  ["admin-organizations", "سازمان‌ها", Building2],
  ["admin-accounts", "کیف پول", Wallet],
  ["admin-projects", "پروژه‌ها", Globe],
  ["admin-payments", "شارژها", Receipt],
  ["admin-usage", "مصرف", History],
  ["admin-report", "گزارش", ChartColumn],
  ["admin-api", "سرویس‌ها", Plug],
  ["admin-history", "تاریخچهٔ مدیریت", History],
  ["admin-skills", "مهارت‌ها", BookOpen],
] as const;
function adminSection(hash: string) {
  const active =
    hash.startsWith("workspace-") || hash === "admin-rate"
      ? "admin-accounts"
      : (tabs.find(([id]) => id === hash)?.[0] ?? "admin-users");
  return active;
}

function AdminNavigation({
  active,
}: {
  active: ReturnType<typeof adminSection>;
}) {
  return (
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
  );
}

function adminTitle(active: ReturnType<typeof adminSection>) {
  return active === "admin-users"
    ? "مدیریت کاربران"
    : (tabs.find(([id]) => id === active)?.[1] ?? "پنل مدیریت");
}
function isDirectory(active: ReturnType<typeof adminSection>) {
  return (
    active === "admin-users" ||
    active === "admin-accounts" ||
    active === "admin-projects"
  );
}
function isLedger(active: ReturnType<typeof adminSection>) {
  return active === "admin-usage" || active === "admin-payments";
}
function useAdminSection() {
  const hash = useLocation({ select: (l) => l.hash });
  const path = useLocation({ select: (l) => l.pathname });
  const params = useLocation({ select: (l) => l.searchStr });
  const [, area, subject] =
    /^\/admin\/(users|organizations)(?:\/([^/]+))?/.exec(path) ?? [];
  const active =
    area === "organizations"
      ? "admin-organizations"
      : area === "users"
        ? "admin-users"
        : adminSection(hash);
  const requested = new URLSearchParams(params);
  const options = new URLSearchParams(params);
  options.delete("from");
  options.delete("to");
  options.delete("id");
  options.delete("tab");
  options.set(
    "view",
    active === "admin-organizations" ? "organizations" : "users",
  );
  if (subject) options.set("id", decodeURIComponent(subject));
  const directoryQuery =
    active === "admin-users" || active === "admin-organizations"
      ? "&" + options.toString()
      : "";
  return { active, subject, requested, directoryQuery, params };
}
export function AdminBillingPage() {
  const { active, subject, requested, directoryQuery, params } =
    useAdminSection();
  const directory = isDirectory(active);
  const ledger = isLedger(active);
  const report = active === "admin-report" || active === "admin-history";
  const { data: session, isPending: sessionPending } = useSession();
  const accountId = session?.user?.id;
  const client = useQueryClient();
  const refreshWallet = () => {
    void client.invalidateQueries({ queryKey: ["billing-account"] });
    void client.invalidateQueries({
      queryKey: ["platform-admin-billing", accountId],
    });
  };
  const hosted = isHostedClientAuthMode();
  const hasSession = !hosted || Boolean(accountId);

  const [range, setRange] = useState(() => ({
    from:
      (subject && requested.get("from")) ||
      new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10),
    to:
      (subject && requested.get("to")) || new Date().toISOString().slice(0, 10),
  }));
  const [draft, setDraft] = useState(range);
  const [search, setSearch] = useState("");
  const query = useQuery({
    queryKey: ["platform-admin-billing", accountId, range, directoryQuery],
    queryFn: ({ signal }) =>
      getAdminBillingOverview(
        range,
        AbortSignal.any([signal, AbortSignal.timeout(20000)]),
        directoryQuery,
      ),
    enabled: hasSession,
    networkMode: "always",
    gcTime: 0,
    retry: false,
  });

  if (
    (!hasSession && !sessionPending) ||
    query.error?.message === "UNAUTHENTICATED" ||
    query.error?.message === "FORBIDDEN"
  ) {
    return (
      <main className="m-6 space-y-3" dir="rtl">
        <h1 className="text-xl font-semibold">
          دسترسی به پنل مدیریت برقرار نیست
        </h1>
        <p>برای ورود به پنل، با ایمیل تأییدشدهٔ مدیر وارد شوید.</p>
        {session?.user?.email ? (
          <p>
            ایمیل حساب فعلی: <span dir="ltr">{session.user.email}</span>
          </p>
        ) : null}
      </main>
    );
  }

  if (query.isPending || (hosted && sessionPending)) {
    return (
      <div className="p-4 space-y-4 overflow-auto" dir="rtl">
        <p role="status">در حال دریافت گزارش مدیریتی…</p>
      </div>
    );
  }
  if (query.isError && !query.data) {
    return (
      <div className="m-6 space-y-3 overflow-auto" dir="rtl">
        <div className="alert alert-error" role="alert">
          {query.error.name === "TimeoutError"
            ? "دریافت گزارش بیش از حد طول کشید. دوباره تلاش کنید."
            : getStandardErrorMessage(query.error, "گزارش دریافت نشد.")}
        </div>
        <button className="btn" onClick={() => void query.refetch()}>
          تلاش دوباره
        </button>
        <button
          className="btn btn-ghost"
          onClick={() => {
            const reset = {
              from: new Date(Date.now() - 29 * 86_400_000)
                .toISOString()
                .slice(0, 10),
              to: new Date().toISOString().slice(0, 10),
            };
            setDraft(reset);
            if (reset.from === range.from && reset.to === range.to)
              void query.refetch();
            setRange(reset);
          }}
        >
          بازگشت به بازهٔ ۳۰ روزه
        </button>
      </div>
    );
  }

  const data = query.data!;
  if ("staff" in data)
    return <StaffPanel data={data} onSaved={refreshWallet} />;
  if ("directory" in data)
    return (
      <main
        dir="rtl"
        className="mx-auto max-w-7xl space-y-4 p-3 sm:p-6"
        data-ph-mask=""
      >
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold">{adminTitle(active)}</h1>
          <button
            className="btn btn-sm"
            disabled={query.isFetching}
            onClick={refreshWallet}
          >
            به‌روزرسانی
          </button>
        </div>
        <AdminNavigation active={active} />
        <AdminUsers
          key={directoryQuery}
          data={data}
          refreshWallet={refreshWallet}
          tab={new URLSearchParams(params).get("tab") ?? ""}
        />
      </main>
    );
  const searchLabel =
    active === "admin-usage"
      ? "جست‌وجوی کاربر، پروژه یا سرویس"
      : "جست‌وجوی نام، ایمیل یا دامنه";
  const rows = filterAdminBilling(data, search);
  return (
    <main
      className="mx-auto h-full overflow-auto w-full min-w-0 max-w-7xl space-y-4 px-3 py-4 sm:space-y-6 sm:p-6"
      dir="rtl"
    >
      <WorkspaceTitle kind="admin" title={adminTitle(active)}>
        <button
          className={headerAction}
          disabled={query.isFetching}
          onClick={() => {
            refreshWallet();
            void client.invalidateQueries({
              queryKey: ["admin-api-balances", accountId],
            });
            void client.invalidateQueries({
              queryKey: ["admin-writing-models", accountId],
            });
          }}
        >
          {query.isFetching ? "در حال دریافت…" : "به‌روزرسانی"}
        </button>
      </WorkspaceTitle>

      {query.isError && (
        <p role="alert" className="alert alert-warning">
          به‌روزرسانی انجام نشد. آخرین گزارش دریافتی را می‌بینید.
        </p>
      )}
      <AdminNavigation active={active} />
      {(directory || ledger || report) && (
        <form
          className="grid grid-cols-2 items-end gap-2 sm:flex sm:flex-wrap sm:gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            setRange(draft);
          }}
        >
          {(report || ledger) && (
            <>
              <label className="min-w-0 text-sm">
                از تاریخ (UTC)
                <input
                  type="date"
                  required
                  className="input input-bordered mt-1 block w-full min-w-0"
                  value={draft.from}
                  max={draft.to}
                  onChange={(event) =>
                    setDraft({ ...draft, from: event.target.value })
                  }
                />
              </label>
              <label className="min-w-0 text-sm">
                تا تاریخ (UTC)
                <input
                  type="date"
                  required
                  className="input input-bordered mt-1 block w-full min-w-0"
                  value={draft.to}
                  min={draft.from}
                  onChange={(event) =>
                    setDraft({ ...draft, to: event.target.value })
                  }
                />
              </label>
              <button className="btn btn-primary col-span-2" type="submit">
                اعمال بازه
              </button>
            </>
          )}
          {!report && (
            <label className="col-span-2 min-w-0 flex-1 text-sm">
              <input
                aria-label={searchLabel}
                placeholder={searchLabel + "…"}
                type="search"
                className="input input-bordered block w-full min-w-0 rounded-xl"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
          )}
        </form>
      )}
      {directory && (
        <AdminDirectory
          section={active}
          data={data}
          rows={rows}
          refreshWallet={refreshWallet}
        />
      )}
      {active === "admin-accounts" && (
        <WalletRateSettings
          enabled={data.canSetRate}
          quote={data.walletQuote}
          onSaved={refreshWallet}
        />
      )}
      {active === "admin-history" && (
        <AdminHistory
          events={data.events ?? []}
          names={
            new Map([
              ...data.users.map((u) => [u.id, u.email] as const),
              ...data.workspaces.map((w) => [w.id, w.name] as const),
            ])
          }
        />
      )}
      {active === "admin-report" && (
        <section id="admin-report" className="space-y-4">
          <AdminBillingSummary data={data} />
          <AdminBillingBreakdown report={data.report} />
        </section>
      )}
      {active === "admin-api" && (
        <AdminServices data={data} accountId={accountId} />
      )}
      {ledger && (
        <AdminLedger
          key={JSON.stringify([active, search, range])}
          section={active}
          usage={rows.usage}
          visiblePayments={rows.visiblePayments}
          search={search}
          usageCount={data.usageCount}
          actorCounts={data.actorCounts}
          range={range}
        />
      )}
      {active === "admin-skills" && (
        <section id="admin-skills">
          <AdminSeoSkills />
        </section>
      )}
    </main>
  );
}
