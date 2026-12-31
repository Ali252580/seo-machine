import type { FinanceRange } from "@/shared/financeRange";
import { AdminReportFilters } from "./AdminReportFilters";
import { WalletReviewPanel } from "./WalletReviewPanel";
import type { AdminBillingOverview } from "@/server/billing/admin-overview";
import { Growth } from "./Growth";
import { CustomerHealth } from "./CustomerHealth";
import {
  AdminHistory,
  StaffPanel,
} from "@/client/features/billing/admin/AdminHistory";
import { WalletRateSettings } from "@/client/features/billing/WalletRateSettings";
import { AdminSeoSkills } from "@/client/features/billing/AdminSeoSkills";
import { tabs, AdminWorkspace } from "./AdminNavigation";
import { useLocation } from "@tanstack/react-router";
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
import { Today } from "./Today";
import { CreditPolicy } from "./FinanceControls";
import { PendingCredits } from "./PendingCredits";
import { AdminLedger } from "@/client/features/billing/admin/AdminLedger";
import { filterAdminBilling } from "@/client/features/billing/admin/filterAdminBilling";

import { AdminUsers } from "./AdminUsers";
import { directoryInput } from "@/shared/growth";

function renderGrowth(
  active: string,
  account: string | undefined,
  data: AdminBillingOverview,
) {
  return active === "admin-growth" ? (
    <Growth account={account} data={data} />
  ) : null;
}
function adminSection(hash: string) {
  const active =
    hash.startsWith("workspace-") || hash === "admin-rate"
      ? "admin-accounts"
      : (tabs.find(([id]) => id === hash)?.[0] ?? "admin-users");
  return active;
}

function adminTitle(active: ReturnType<typeof adminSection>, subject?: string) {
  if (subject)
    return active === "admin-organizations"
      ? "پروندهٔ سازمان"
      : "پروندهٔ کاربر";
  return active === "admin-users"
    ? "مدیریت کاربران"
    : active === "admin-organizations"
      ? "مدیریت سازمان‌ها"
      : (tabs.find(([id]) => id === active)?.[1] ?? "پنل مدیریت");
}
function isDirectory(active: ReturnType<typeof adminSection>) {
  return (
    active === "admin-users" ||
    active === "admin-accounts" ||
    active === "admin-projects"
  );
}
function searchHint(active: string) {
  return active === "admin-usage"
    ? "جست‌وجوی کاربر، پروژه یا سرویس"
    : "جست‌وجوی نام، ایمیل یا دامنه";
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
    active === "admin-reconciliation"
      ? "&view=reconciliation"
      : active === "admin-users" || active === "admin-organizations"
        ? "&" + options.toString()
        : "";
  return {
    active,
    subject,
    requested,
    directoryQuery,
    tab: requested.get("tab") ?? "",
  };
}
function updatedAtLabel(time: number) {
  return time
    ? "آخرین دریافت · " +
        new Date(time).toLocaleString("fa-IR", {
          dateStyle: "short",
          timeStyle: "short",
        })
    : undefined;
}
function initialRange(subject: string | undefined, requested: URLSearchParams) {
  return {
    from:
      (subject && requested.get("from")) ||
      new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10),
    to:
      (subject && requested.get("to")) || new Date().toISOString().slice(0, 10),
  };
}
export function AdminBillingPage() {
  const { active, subject, requested, directoryQuery, tab } = useAdminSection();
  const directory = isDirectory(active);
  const ledger = isLedger(active);
  const report = [
    "admin-growth",
    "admin-health",
    "admin-report",
    "admin-history",
  ].includes(active);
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

  const [range, setRange] = useState<FinanceRange>(() =>
    initialRange(subject, requested),
  );
  const [revision, refreshDetails] = useState(0);
  const [draft, setDraft] = useState(range);
  const [filter, setFilter] = useState({ section: active, value: "" });
  const search = filter.section === active ? filter.value : "";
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
      <main
        className="mx-auto mt-6 max-w-lg space-y-3 rounded-xl border border-base-300 bg-base-100 p-5 text-sm leading-7"
        data-ph-mask=""
        dir="rtl"
      >
        <h1 className="text-xl font-semibold">
          دسترسی به پنل مدیریت برقرار نیست
        </h1>
        <p>برای ورود به پنل، با ایمیل تأییدشدهٔ مدیر وارد شوید.</p>
        {session?.user?.email ? (
          <p>
            ایمیل حساب فعلی:{" "}
            <span dir="ltr" className="wrap-anywhere">
              {session.user.email}
            </span>
          </p>
        ) : null}
      </main>
    );
  }

  if (query.isPending || (hosted && sessionPending)) {
    return (
      <div className="mx-auto max-w-7xl space-y-4 p-5 text-sm" dir="rtl">
        <p className="flex items-center gap-3" role="status">
          <span
            className="loading loading-spinner loading-sm text-primary"
            aria-hidden
          />
          در حال دریافت گزارش مدیریتی…
        </p>
      </div>
    );
  }
  if (query.isError && !query.data) {
    return (
      <div className="mx-auto max-w-lg flex flex-wrap gap-3 p-4" dir="rtl">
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
            const reset = initialRange(undefined, requested);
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

  const data = query.data;
  if ("staff" in data)
    return <StaffPanel data={data} onSaved={refreshWallet} />;
  const heading = {
    active,
    account: accountId,
    title: adminTitle(active, subject),
    updated: updatedAtLabel(query.dataUpdatedAt),
    refreshing: query.isFetching,
  };
  if ("directory" in data || "reconciliation" in data)
    return (
      <AdminWorkspace {...heading} onRefresh={refreshWallet}>
        {query.isError && "directory" in data && (
          <p className="alert alert-warning" role="alert">
            به‌روزرسانی انجام نشد. آخرین اطلاعات دریافتی را می‌بینید.
          </p>
        )}
        {"reconciliation" in data ? (
          <WalletReviewPanel data={data} stale={query.isError} />
        ) : (
          <AdminUsers
            account={accountId}
            key={directoryQuery}
            returnPage={directoryInput.shape.page.parse(requested.get("page"))}
            data={data}
            refreshWallet={refreshWallet}
            tab={tab}
          />
        )}
      </AdminWorkspace>
    );
  const searchLabel = searchHint(active);
  const rows = filterAdminBilling(data, search);
  return (
    <AdminWorkspace
      {...heading}
      onRefresh={() => {
        refreshWallet();
        refreshDetails((n) => n + 1);
        void client.invalidateQueries({
          queryKey: ["admin-api-balances", accountId],
        });
        void client.invalidateQueries({
          queryKey: ["admin-writing-models", accountId],
        });
      }}
    >
      {query.isError && (
        <p role="alert" className="alert alert-warning">
          به‌روزرسانی انجام نشد. آخرین گزارش دریافتی را می‌بینید.
        </p>
      )}

      {(directory || ledger || report) && (
        <AdminReportFilters
          showDates={report || ledger}
          showSearch={!report}
          draft={draft}
          setDraft={setDraft}
          setRange={setRange}
          searchLabel={searchLabel}
          search={search}
          onSearch={(value) => setFilter({ section: active, value })}
        />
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
        <>
          <CreditPolicy refresh={refreshWallet} />
          <PendingCredits refresh={refreshWallet} />
          <WalletRateSettings
            enabled={data.canSetRate}
            quote={data.walletQuote}
            onSaved={refreshWallet}
          />
        </>
      )}
      {active === "admin-history" && (
        <AdminHistory
          embedded={false}
          events={data.events ?? []}
          names={
            new Map([
              ...data.projects.map((p) => [p.id, p.domain || p.name] as const),
              ...data.users.map((u) => [u.id, u.email] as const),
              ...data.workspaces.map((w) => [w.id, w.name] as const),
            ])
          }
        />
      )}
      {renderGrowth(active, accountId, data)}
      {active === "admin-health" && <CustomerHealth data={data} />}
      {active === "admin-report" && (
        <section className="space-y-4">
          <Today accountId={accountId} />
          <AdminBillingSummary data={data} />
          <AdminBillingBreakdown report={data.report} />
        </section>
      )}
      {active === "admin-api" && (
        <AdminServices data={data} accountId={accountId} />
      )}
      {ledger && (
        <AdminLedger
          key={JSON.stringify([active, search, range, revision])}
          section={active}
          visiblePayments={rows.visiblePayments}
          search={search}
          usageCount={data.usageCount}
          actorCounts={data.actorCounts}
          range={range}
        />
      )}
      {active === "admin-skills" && (
        <section>
          <AdminSeoSkills />
        </section>
      )}
    </AdminWorkspace>
  );
}
