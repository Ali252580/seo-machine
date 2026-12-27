import {
  WorkspaceTitle,
  headerAction,
} from "@/client/components/WorkspaceTitle";
import { WalletRateSettings } from "@/client/features/billing/WalletRateSettings";
import { AdminSeoSkills } from "@/client/features/billing/AdminSeoSkills";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  getAdminBillingOverview,
  getPlatformAdminAccess,
} from "@/client/features/billing/admin-queries";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { useSession } from "@/lib/auth-client";
import { isHostedClientAuthMode } from "@/lib/auth-mode";
import {
  AdminServices,
  AdminApiBalances,
} from "@/client/features/billing/admin/AdminServices";
import {
  AdminBillingSummary,
  AdminBillingBreakdown,
} from "@/client/features/billing/admin/AdminBillingSummary";
import { AdminDirectory } from "@/client/features/billing/admin/AdminDirectory";
import { AdminLedger } from "@/client/features/billing/admin/AdminLedger";
import { filterAdminBilling } from "@/client/features/billing/admin/filterAdminBilling";

export const Route = createFileRoute("/_app/admin/billing")({
  component: AdminBillingPage,
});

function AdminBillingPage() {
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
  const access = useQuery({
    queryKey: ["platform-admin-access", accountId],
    queryFn: ({ signal }) =>
      getPlatformAdminAccess(
        AbortSignal.any([signal, AbortSignal.timeout(12000)]),
      ),
    enabled: hosted && !!accountId,
    networkMode: "always",
    retry: false,
  });
  const [range, setRange] = useState(() => ({
    from: new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10),
    to: new Date().toISOString().slice(0, 10),
  }));
  const [draft, setDraft] = useState(range);
  const [search, setSearch] = useState("");
  const query = useQuery({
    queryKey: ["platform-admin-billing", accountId, range],
    queryFn: ({ signal }) =>
      getAdminBillingOverview(
        range,
        AbortSignal.any([signal, AbortSignal.timeout(20000)]),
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
        {access.data === true && !access.isError && (
          <AdminApiBalances accountId={accountId} costs={[]} />
        )}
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
        {access.data === true && !access.isError && (
          <AdminApiBalances accountId={accountId} costs={[]} />
        )}
      </div>
    );
  }

  const data = query.data!;
  const rows = filterAdminBilling(data, search);
  return (
    <main
      className="mx-auto h-full overflow-auto w-full min-w-0 max-w-7xl space-y-4 px-3 py-4 sm:space-y-6 sm:p-6"
      dir="rtl"
    >
      <WorkspaceTitle kind="admin" title="پنل مدیریت">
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
      <nav
        className="flex max-w-full gap-1 overflow-x-auto rounded-xl border border-base-300 bg-base-200/50 p-1.5 [&>a]:shrink-0 [&>a]:whitespace-nowrap sm:flex-wrap sm:p-2"
        aria-label="بخش‌های پنل مدیریت"
      >
        <a className="btn btn-ghost btn-sm" href="#admin-api">
          سرویس‌ها و کلیدهای API
        </a>
        <a className="btn btn-ghost btn-sm" href="#admin-users">
          کاربران
        </a>
        <a className="btn btn-ghost btn-sm" href="#admin-accounts">
          فضاهای کاری و موجودی
        </a>
        <a className="btn btn-ghost btn-sm" href="#admin-rate">
          تنظیم نرخ ریال
        </a>
        <a className="btn btn-ghost btn-sm" href="#admin-projects">
          پروژه‌ها و اتصال‌ها
        </a>
        <a className="btn btn-ghost btn-sm" href="#admin-payments">
          شارژها
        </a>
        <a className="btn btn-ghost btn-sm" href="#admin-usage">
          مصرف
        </a>
        <a className="btn btn-ghost btn-sm" href="#admin-skills">
          مهارت‌های سئو
        </a>
      </nav>

      <form
        className="grid grid-cols-2 items-end gap-2 sm:flex sm:flex-wrap sm:gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setRange(draft);
        }}
      >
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
            onChange={(event) => setDraft({ ...draft, to: event.target.value })}
          />
        </label>
        <button className="btn btn-primary col-span-2" type="submit">
          اعمال بازه
        </button>
        <label className="col-span-2 min-w-0 text-sm">
          جست‌وجوی ایمیل، نام یا دامنه
          <input
            type="search"
            className="input input-bordered mt-1 block w-full min-w-0"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      </form>
      <WalletRateSettings
        enabled={data.canSetRate}
        quote={data.walletQuote}
        onSaved={refreshWallet}
      />
      <AdminBillingSummary data={data} />
      <AdminServices data={data} accountId={accountId} />
      <AdminBillingBreakdown report={data.report} />
      <AdminDirectory data={data} rows={rows} refreshWallet={refreshWallet} />
      <AdminLedger
        usage={rows.usage}
        visiblePayments={rows.visiblePayments}
        usageCount={data.usageCount}
        range={range}
      />
      <section id="admin-skills">
        <AdminSeoSkills />
      </section>
    </main>
  );
}
