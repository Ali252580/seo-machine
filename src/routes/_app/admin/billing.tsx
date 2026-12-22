import {
  addAdminWalletCredit,
  getAdminApiBalances,
  inspectAdminWritingModel,
  listAdminWritingModels,
} from "@/serverFunctions/admin-billing";
import { WalletRateSettings } from "@/client/features/billing/WalletRateSettings";
import { normalizeAmount, creditAmount, walletLabel } from "@/shared/wallet";
import { AUTUMN_SEO_DATA_CREDITS_PER_USD as creditsPerDollar } from "@/shared/billing";
import { AdminSeoSkills } from "@/client/features/billing/AdminSeoSkills";
import { OpenAIProjects } from "@/client/features/billing/OpenAIProjects";
import { formatPersianDate } from "@/shared/format";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  getAdminBillingOverview,
  getPlatformAdminAccess,
} from "@/client/features/billing/admin-queries";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { billingUsageCsv } from "@/client/features/billing/admin-export";
import { useSession } from "@/lib/auth-client";
import { isHostedClientAuthMode } from "@/lib/auth-mode";

export const Route = createFileRoute("/_app/admin/billing")({
  component: AdminBillingPage,
});

const usd = (value: number) =>
  `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 6 })}`;
const date = (value: string | Date) =>
  formatPersianDate(value, { dateStyle: "medium" });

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
  const money = (n: number) =>
    data.walletRialsPerDollar
      ? walletLabel(n, data.walletRialsPerDollar) + " · " + usd(n)
      : usd(n);
  const searchTerm = search.trim().toLowerCase();
  const matches = (...values: (string | null)[]) =>
    values.join(" ").toLowerCase().includes(searchTerm);
  const workspaceById = new Map(data.workspaces.map((row) => [row.id, row]));
  const nameByEmail = new Map(data.users.map((row) => [row.email, row.name]));
  const projectMatches = new Set(
    data.projects
      .filter((p) => matches(p.domain, p.name))
      .map((p) => p.organizationId),
  );
  const matchesWorkspace = (id: string) => {
    const workspace = workspaceById.get(id);
    if (!workspace) return false;
    return (
      matches(workspace.name, workspace.ownerEmail) ||
      projectMatches.has(id) ||
      workspace.memberEmails.some((email) =>
        matches(email, nameByEmail.get(email) ?? null),
      )
    );
  };
  const visibleProjects = data.projects.filter((row) => {
    return (
      matches(
        row.name,
        row.domain,
        row.searchConsoleSite,
        row.analyticsProperty,
      ) || matchesWorkspace(row.organizationId)
    );
  });
  const visibleWorkspaces = data.workspaces.filter((row) =>
    matchesWorkspace(row.id),
  );
  const visibleUsers = data.users.filter(
    (row) =>
      matches(
        row.name,
        row.email,
        ...row.workspaces.map((workspace) => workspace.name),
      ) || row.workspaces.some((w) => projectMatches.has(w.id)),
  );
  const visiblePayments = data.payments.filter((row) =>
    matchesWorkspace(row.organizationId),
  );
  const usage = data.usage.filter((row) =>
    matches(
      row.userEmail,
      row.organizationName,
      row.projectName,
      row.feature,
      row.provider,
    ),
  );
  const exportUsage = () => {
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", billingUsageCsv(usage)], {
        type: "text/csv;charset=utf-8",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `usage-${range.from}-${range.to}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <main
      className="mx-auto h-full overflow-auto w-full min-w-0 max-w-7xl space-y-4 px-3 py-4 sm:space-y-6 sm:p-6"
      dir="rtl"
    >
      <header className="flex items-center justify-between gap-2">
        <h1 className="min-w-0 text-lg font-semibold sm:text-2xl">
          پنل مدیریت
        </h1>
        <button
          className="btn btn-outline btn-sm shrink-0"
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
      </header>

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
      <details className="text-xs leading-6 text-base-content/75">
        <summary className="cursor-pointer font-medium">
          جزئیات محاسبهٔ هزینه و مصرف
        </summary>
        <p className="text-xs leading-6 text-base-content/60">
          موجودی‌ها فعلی‌اند. فروش و مصرف مربوط به بازهٔ انتخابی‌اند. جزئیات
          مصرف از زمان نصب این نسخه ثبت شده‌اند. حاشیهٔ مصرف، سود خالص نیست.
          هزینهٔ رتبه‌یابی بر اساس نرخ هر جست‌وجو برآورد می‌شود.
        </p>
      </details>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="کاربران"
          value={data.summary.users.toLocaleString("fa-IR")}
        />
        <Stat
          label="سازمان‌ها"
          value={data.summary.organizations.toLocaleString("fa-IR")}
        />
        <Stat
          label="پروژه‌های فعال"
          value={data.summary.activeProjects.toLocaleString("fa-IR")}
        />
        <Stat
          label="پروژه‌های متصل به گوگل"
          value={data.summary.connectedProjects.toLocaleString("fa-IR")}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Stat
          label="موجودی کل فضاهای کاری"
          value={money(data.summary.totalBalanceUsd)}
        />
        <Stat
          label="اعتبار فروخته‌شده در بازه"
          value={money(data.summary.salesUsd)}
        />
        <Stat
          label="شارژ دستی مدیر"
          value={money(data.summary.manualCreditsUsd)}
        />
        <Stat
          label="پرداخت‌های موفق"
          value={data.summary.successfulPayments.toLocaleString("fa-IR")}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Stat
          label="هزینهٔ پایهٔ سرویس‌ها"
          value={usd(data.report.rawCostUsd)}
        />
        <Stat label="اعتبار مصرف‌شده" value={usd(data.report.chargedUsd)} />
        <Stat label="حاشیهٔ مصرف" value={usd(data.report.marginUsd)} />
        <Stat
          label="پرداخت ثبت‌شده به ریال"
          value={(data.report.paidIrt * 10).toLocaleString("fa-IR")}
        />
        <Stat
          label="پرداخت ثبت‌شده تتر"
          value={data.report.paidUsdt.toFixed(2)}
        />
      </div>

      <section id="admin-api" className="space-y-4">
        <AdminApiBalances
          accountId={accountId}
          costs={data.report.byProvider}
        />
        <OpenAIProjects
          rows={data.openAIProjects ?? []}
          rate={data.walletRialsPerDollar}
        />
        <AdminWritingModel key={accountId} accountId={accountId} />
      </section>
      <AdminTable title="فروش بسته‌های شارژ">
        <thead>
          <tr>
            <th>بسته</th>
            <th>تعداد فروش موفق</th>
            <th>اعتبار فروخته‌شده</th>
          </tr>
        </thead>
        <tbody>
          {data.report.packages.map((row) => (
            <tr key={row.amountUsd}>
              <td dir="ltr">{usd(row.amountUsd)}</td>
              <td>{row.count.toLocaleString("fa-IR")}</td>
              <td>{row.soldCredits.toLocaleString("fa-IR")}</td>
            </tr>
          ))}
        </tbody>
      </AdminTable>
      <AdminTable title="مصرف به تفکیک ابزار و ارائه‌دهنده">
        <thead>
          <tr>
            <th>ابزار / ارائه‌دهنده</th>
            <th>تعداد ثبت</th>
            <th>هزینهٔ پایه</th>
            <th>مصرف اعتبار</th>
            <th>حاشیهٔ مصرف</th>
          </tr>
        </thead>
        <tbody>
          {[...data.report.byFeature, ...data.report.byProvider].map(
            (row, index) => (
              <tr key={`${index}-${row.id}`}>
                <td>{featureLabel(row.id)}</td>
                <td>{row.calls.toLocaleString("fa-IR")}</td>
                <td dir="ltr">{usd(row.rawCostUsd)}</td>
                <td dir="ltr">{usd(row.chargedUsd)}</td>
                <td dir="ltr">{usd(row.marginUsd)}</td>
              </tr>
            ),
          )}
        </tbody>
      </AdminTable>

      <AdminTable id="admin-accounts" title="فضاهای کاری و موجودی">
        <thead>
          <tr>
            <th>سازمان</th>
            <th>مالک</th>
            <th>اعضا</th>
            <th>پروژهٔ فعال</th>
            <th>موجودی و شارژ دستی</th>
            <th>شارژ در بازه</th>
            <th>پرداخت موفق</th>
            <th>مصرف در بازه</th>
          </tr>
        </thead>
        <tbody>
          {visibleWorkspaces.length === 0 && (
            <EmptyRow columns={8}>فضای کاری پیدا نشد.</EmptyRow>
          )}
          {visibleWorkspaces.map((row) => (
            <tr
              key={row.id}
              id={`workspace-${row.id}`}
              className="scroll-mt-4 target:bg-primary/10"
            >
              <td>{row.name}</td>
              <td dir="ltr">{row.ownerEmail ?? "—"}</td>
              <td>{row.memberCount.toLocaleString("fa-IR")}</td>
              <td>
                {row.projectCount.toLocaleString("fa-IR")}
                <div className="text-xs">
                  {data.projects
                    .filter((p) => p.organizationId === row.id && !p.archivedAt)
                    .map((p) => (
                      <bdi key={p.id} className="block">
                        {p.domain || p.name}
                      </bdi>
                    ))}
                </div>
              </td>
              <td>
                <div dir="ltr">{usd(row.balanceUsd)}</div>
                {data.walletRialsPerDollar ? (
                  <div>
                    {Math.round(
                      row.balanceUsd * data.walletRialsPerDollar,
                    ).toLocaleString("fa-IR")}{" "}
                    ریال
                  </div>
                ) : null}
                <WalletCreditForm
                  organizationId={row.id}
                  organizationName={row.name}
                  rate={data.walletRialsPerDollar}
                  onSaved={refreshWallet}
                />
              </td>
              <td dir="ltr">{usd(row.topupsUsd)}</td>
              <td>{row.successfulPayments.toLocaleString("fa-IR")}</td>
              <td dir="ltr">{usd(row.usageUsd)}</td>
            </tr>
          ))}
        </tbody>
      </AdminTable>

      <AdminTable id="admin-users" title="کاربران">
        <thead>
          <tr>
            <th>نام</th>
            <th>ایمیل</th>
            <th>فضاهای کاری</th>
            <th>تاریخ عضویت</th>
            <th>مصرف اعتبار</th>
            <th>تعداد ثبت مصرف</th>
          </tr>
        </thead>
        <tbody>
          {visibleUsers.length === 0 && (
            <EmptyRow columns={6}>کاربری پیدا نشد.</EmptyRow>
          )}
          {visibleUsers.map((row) => (
            <tr key={row.id}>
              <td>{row.name}</td>
              <td dir="ltr">{row.email}</td>
              <td>
                {row.workspaces.length ? (
                  <ul className="space-y-1">
                    {row.workspaces.map((workspace) => (
                      <li key={workspace.id}>
                        {matchesWorkspace(workspace.id) ? (
                          <a
                            className="link link-hover"
                            href={`#workspace-${workspace.id}`}
                          >
                            {workspace.name} ·{" "}
                            {money(workspaceById.get(workspace.id)!.balanceUsd)}
                          </a>
                        ) : (
                          workspace.name
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  "—"
                )}
              </td>
              <td>{date(row.createdAt)}</td>
              <td dir="ltr">{usd(row.usageUsd)}</td>
              <td>{row.calls.toLocaleString("fa-IR")}</td>
            </tr>
          ))}
        </tbody>
      </AdminTable>

      <AdminTable id="admin-projects" title="پروژه‌ها و اتصال‌ها">
        <thead>
          <tr>
            <th>پروژه</th>
            <th>فضای کاری</th>
            <th>مالک</th>
            <th>وضعیت پروژه</th>
            <th>سرچ کنسول</th>
            <th>گوگل آنالیتیکس</th>
            <th>ردیابی رتبه</th>
          </tr>
        </thead>
        <tbody>
          {visibleProjects.length === 0 ? (
            <tr>
              <td colSpan={7}>پروژه‌ای برای نمایش پیدا نشد.</td>
            </tr>
          ) : (
            visibleProjects.map((row) => {
              const workspace = workspaceById.get(row.organizationId);
              return (
                <tr key={row.id}>
                  <td>
                    <div className="font-medium">
                      {row.name === "Default" ? "پیش‌فرض" : row.name}
                    </div>
                    <div className="mt-1 text-xs text-base-content/60">
                      <bdi>{row.domain ?? "دامنه ثبت نشده"}</bdi>
                    </div>
                  </td>
                  <td>{workspace?.name ?? "—"}</td>
                  <td dir="ltr">{workspace?.ownerEmail ?? "—"}</td>
                  <td>{row.archivedAt ? "بایگانی‌شده" : "فعال"}</td>
                  <td>
                    <ConnectionDetail value={row.searchConsoleSite} />
                  </td>
                  <td>
                    <ConnectionDetail
                      value={row.analyticsProperty || row.analyticsPropertyId}
                    />
                  </td>
                  <td>
                    {row.rankTracking ? (
                      <>
                        <div>پیکربندی فعال</div>
                        <div className="text-xs text-base-content/60">
                          {row.rankTracking.lastCheckedAt
                            ? `آخرین بررسی ${date(row.rankTracking.lastCheckedAt)}`
                            : "در انتظار اولین بررسی"}
                        </div>
                      </>
                    ) : (
                      "غیرفعال"
                    )}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </AdminTable>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-base-content/60">
          {data.usageCount.toLocaleString("fa-IR")} رکورد در این بازه. جست‌وجو و
          خروجی به ۵۰۰ رکورد آخر محدود است.
        </p>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={exportUsage}
        >
          خروجی CSV مصرف
        </button>
      </div>
      <AdminTable id="admin-usage" title="دفتر مصرف">
        <thead>
          <tr>
            <th>کاربر</th>
            <th>حساب</th>
            <th>پروژه</th>
            <th>ابزار</th>
            <th>ارائه‌دهنده</th>
            <th>هزینهٔ پایه</th>
            <th>اعتبار کسرشده</th>
            <th>موجودی پس از مصرف</th>
            <th>تاریخ</th>
          </tr>
        </thead>
        <tbody>
          {usage.length === 0 ? (
            <tr>
              <td colSpan={9}>مصرفی در این بازه یا جست‌وجو ثبت نشده است.</td>
            </tr>
          ) : (
            usage.map((row) => (
              <tr key={row.id}>
                <td dir="ltr">{row.userEmail}</td>
                <td>{row.organizationName}</td>
                <td>
                  <bdi>{row.projectName ?? row.projectId ?? "—"}</bdi>
                </td>
                <td>{featureLabel(row.feature)}</td>
                <td>{row.provider}</td>
                <td dir="ltr">${(row.rawCostMicros / 1_000_000).toFixed(5)}</td>
                <td>{row.chargedCredits.toLocaleString("fa-IR")}</td>
                <td>{row.balanceAfter.toLocaleString("fa-IR")}</td>
                <td>
                  {formatPersianDate(row.createdAt, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </AdminTable>

      <AdminTable id="admin-payments" title="تاریخچه شارژها">
        <thead>
          <tr>
            <th>سازمان</th>
            <th>روش</th>
            <th>وضعیت</th>
            <th>اعتبار کیف پول</th>
            <th>مبلغ پرداختی</th>
            <th>تاریخ</th>
          </tr>
        </thead>
        <tbody>
          {visiblePayments.length === 0 && (
            <EmptyRow columns={6}>
              شارژی در این بازه یا جست‌وجو پیدا نشد.
            </EmptyRow>
          )}
          {visiblePayments.map((row) => (
            <tr key={row.id}>
              <td>{row.organizationName}</td>
              <td>
                {
                  {
                    nextpay: "نکست‌پی",
                    zarinpal: "زرین‌پال",
                    usdt_trc20: "تتر TRC20",
                    admin_credit: "شارژ دستی ادمین",
                  }[row.provider]
                }
              </td>
              <td>{paymentStatus(row.status)}</td>
              <td dir="ltr">{usd(row.amountUsd)}</td>
              <td>
                {row.amountIrt != null
                  ? `${(row.amountIrt * 10).toLocaleString("fa-IR")} ریال`
                  : row.amountUsdtMicros != null
                    ? `${(row.amountUsdtMicros / 1_000_000).toLocaleString("fa-IR", { maximumFractionDigits: 6 })} تتر`
                    : "—"}
              </td>
              <td>{date(row.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </AdminTable>
      <section id="admin-skills">
        <AdminSeoSkills />
      </section>
    </main>
  );
}

function AdminWritingModel({ accountId }: { accountId?: string }) {
  const models = useQuery({
    queryKey: ["admin-writing-models", accountId],
    queryFn: () => listAdminWritingModels(),
    gcTime: 0,
    retry: false,
  });
  const check = useMutation({ mutationFn: () => inspectAdminWritingModel() });
  const result = check.data;
  const labels = {
    unconfigured: "سرویس نگارش تنظیم نشده است.",
    selected: "این سرویس برای نگارش انتخاب شده است.",
    accessible: "OpenAI دسترسی به مدل را تأیید کرد.",
    rejected: "OpenAI درخواست بررسی مدل را رد کرد.",
    unreachable: "ارتباط سرور با OpenAI برقرار نشد.",
  };
  return (
    <section className="space-y-2 rounded-lg border border-base-300 p-4">
      <h2 className="font-semibold">وضعیت سرویس نگارش مقاله</h2>
      {models.isPending && <p role="status">در حال دریافت مدل‌ها…</p>}
      {models.isError && <p role="alert">فهرست مدل‌ها دریافت نشد.</p>}
      {models.data && (
        <div className="overflow-x-auto">
          <table className="table table-sm">
            <thead>
              <tr>
                <th>سرویس</th>
                <th>مدل</th>
                <th>وضعیت</th>
              </tr>
            </thead>
            <tbody>
              {models.data.map((row) => (
                <tr key={row.provider}>
                  <td>{row.provider}</td>
                  <td>
                    <bdi>{row.model}</bdi>
                  </td>
                  <td>
                    {row.active ? (
                      <span className="badge badge-success">فعال</span>
                    ) : row.configured ? (
                      "تنظیم‌شده"
                    ) : (
                      "تنظیم نشده"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <button
        type="button"
        className="btn btn-outline btn-sm"
        disabled={check.isPending}
        onClick={() => check.mutate()}
      >
        {check.isPending ? "در حال بررسی…" : "بررسی اتصال نویسنده"}
      </button>
      {check.isError && <p role="alert">وضعیت سرویس نگارش دریافت نشد.</p>}
      {result && (
        <div role="status">
          {"model" in result && (
            <p dir="ltr" className="text-right">
              {result.provider} / {result.model}
            </p>
          )}
          <p>{labels[result.status]}</p>
          {"httpStatus" in result && result.status === "rejected" && (
            <p dir="ltr" className="text-right">
              HTTP {result.httpStatus}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function AdminApiBalances({
  accountId,
  costs,
}: {
  accountId?: string;
  costs: { id: string; rawCostUsd: number; calls: number }[];
}) {
  const query = useQuery({
    queryKey: ["admin-api-balances", accountId],
    queryFn: ({ signal }) =>
      getAdminApiBalances({
        signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      }),
    staleTime: 60_000,
    gcTime: 60_000,
    retry: false,
  });
  const statusLabel = {
    available: "دریافت شد",
    unconfigured: "تنظیم نشده",
    unsupported: "تنظیم‌شده · مانده در دسترس نیست",
    unavailable: "دریافت مانده ناموفق",
  };
  const unitLabel = { usd: "دلار", search: "جست‌وجو", credit: "اعتبار" };

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">موجودی سرویس‌ها</h2>
        <button
          className="btn btn-sm btn-outline"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          {query.isFetching ? "در حال دریافت…" : "بررسی مانده"}
        </button>
      </div>
      {query.isError && <p role="alert">دریافت ماندهٔ سرویس‌ها انجام نشد.</p>}
      {query.data && !query.isError && (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {query.data
            .filter(
              (row) =>
                row.status !== "unconfigured" &&
                (row.status === "available" ||
                  row.status === "unavailable" ||
                  row.name === "OpenAI"),
            )
            .map((row) => (
              <div
                key={row.name}
                className="rounded-xl border border-base-300 p-3 text-sm"
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <strong>
                    <bdi>{row.name}</bdi>
                  </strong>
                  {row.status === "available" && row.remaining !== undefined ? (
                    <span
                      className={
                        row.remaining <= 0
                          ? "text-error font-semibold"
                          : "font-semibold"
                      }
                    >
                      {row.remaining.toLocaleString("fa-IR", {
                        maximumFractionDigits: 6,
                      })}{" "}
                      {unitLabel[row.unit]} باقی‌مانده
                    </span>
                  ) : row.name === "OpenAI" ? (
                    <a
                      className="link link-primary"
                      href="https://platform.openai.com/settings/organization/billing/overview"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      مشاهدهٔ مانده در OpenAI
                    </a>
                  ) : (
                    <span>مانده در دسترس نیست</span>
                  )}
                </div>
                <p className="mt-1 text-xs leading-5 text-base-content/70">
                  {row.uses}
                </p>
              </div>
            ))}
        </div>
      )}
      <details className="rounded-xl border border-base-300 p-3">
        <summary className="cursor-pointer">
          جزئیات کلیدها، مصرف و هزینه‌ها
        </summary>
        <AdminTable title="کلیدها، کاربرد و ماندهٔ سرویس‌ها">
          <thead>
            <tr>
              <th>سرویس</th>
              <th>تنظیمات سرور و محل مصرف</th>
              <th>هزینهٔ ثبت‌شده در بازه</th>
              <th>مصرف اعلامی سرویس</th>
              <th>ماندهٔ سرویس</th>
              <th>وضعیت</th>
            </tr>
          </thead>
          <tbody>
            {query.isPending && (
              <EmptyRow columns={6}>در حال دریافت مانده…</EmptyRow>
            )}
            {query.isError && (
              <EmptyRow columns={6}>ماندهٔ سرویس‌ها دریافت نشد.</EmptyRow>
            )}
            {!query.isError &&
              query.data?.map((row) => {
                const local = costs.find(
                  (c) =>
                    c.id.toLowerCase() ===
                    (row.name === "سرویس ایران"
                      ? "iran-playwright"
                      : row.name.toLowerCase()),
                );
                const format = (value: number | undefined) =>
                  value == null
                    ? "—"
                    : `${value.toLocaleString("fa-IR", { maximumFractionDigits: 6 })} ${unitLabel[row.unit]}`;
                return (
                  <tr key={row.name}>
                    <td className="font-medium">{row.name}</td>
                    <td className="min-w-52">
                      <p>{row.uses}</p>
                      <ul
                        className="mt-1 text-xs text-base-content/65"
                        dir="ltr"
                      >
                        {row.keys.map((key) => (
                          <li key={key}>
                            <code>{key}</code>
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td>
                      {local ? (
                        <>
                          <bdi dir="ltr">{usd(local.rawCostUsd)}</bdi>
                          <p className="text-xs">
                            {local.calls.toLocaleString("fa-IR")} ثبت
                          </p>
                        </>
                      ) : row.name.startsWith("SerpApi ·") ? (
                        "در جمع SerpApi"
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      {format(
                        row.status === "available" ? row.used : undefined,
                      )}
                    </td>
                    <td>
                      {row.status === "available" && row.remaining === 0 ? (
                        <span className="badge badge-error">تمام شده</span>
                      ) : (
                        format(
                          row.status === "available"
                            ? row.remaining
                            : undefined,
                        )
                      )}
                      {row.name === "OpenAI" &&
                        row.status !== "unconfigured" && (
                          <a
                            href="https://platform.openai.com/settings/organization/billing/overview"
                            className="link link-primary block"
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            مشاهده در OpenAI
                          </a>
                        )}
                    </td>
                    <td>
                      <div>{statusLabel[row.status]}</div>
                      <div className="text-xs text-base-content/65">
                        {row.scope}
                      </div>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </AdminTable>
      </details>
    </>
  );
}

function featureLabel(id: string) {
  return (
    (
      {
        keyword_research: "تحقیق کلمات کلیدی",
        domain_overview: "بررسی دامنه",
        backlinks: "بک‌لینک",
        site_audit: "ممیزی سایت",
        rank_tracking: "ردیابی رتبه",
        agent: "عامل SAM",
        local_seo: "سئوی محلی",
        ai_citations: "حضور در هوش مصنوعی",
        ai_prompt_responses: "پاسخ هوش مصنوعی",
      } as Record<string, string>
    )[id] ?? id
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-base-300 bg-base-100 p-4">
      <div className="text-sm text-base-content/60">{label}</div>
      <div
        className="mt-1 break-words text-lg font-bold tabular-nums"
        dir="auto"
      >
        {value}
      </div>
    </div>
  );
}

function AdminTable({
  id,
  title,
  children,
}: {
  id?: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-4 overflow-hidden rounded-xl border border-base-300 bg-base-100"
      data-ph-mask
    >
      <h2 className="border-b border-base-300 px-4 py-3 font-semibold">
        {title}
      </h2>
      <div className="overflow-x-auto">
        <table className="table table-sm">{children}</table>
      </div>
    </section>
  );
}

function ConnectionDetail({ value }: { value: string | null }) {
  if (!value) return <span className="text-base-content/60">متصل نشده</span>;
  return (
    <>
      <span className="badge badge-success badge-soft badge-sm">
        اتصال ثبت‌شده
      </span>
      <div className="mt-1 max-w-56 break-all text-xs">
        <bdi>{value}</bdi>
      </div>
    </>
  );
}

function EmptyRow({
  columns,
  children,
}: {
  columns: number;
  children: string;
}) {
  return (
    <tr>
      <td colSpan={columns} className="text-base-content/60">
        {children}
      </td>
    </tr>
  );
}

function paymentStatus(status: string) {
  return (
    (
      {
        pending: "در انتظار",
        verified: "تأییدشده",
        credited: "واریزشده",
        failed: "ناموفق",
      } as Record<string, string>
    )[status] ?? status
  );
}

function WalletCreditForm({
  organizationId,
  organizationName,
  rate,
  onSaved,
}: {
  organizationId: string;
  organizationName: string;
  rate?: number | null;
  onSaved: () => void;
}) {
  const [id, setId] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<"USD" | "IRR">(rate ? "IRR" : "USD");
  const parsed = normalizeAmount(amount);
  const credits = creditAmount(parsed, currency, rate);
  const save = useMutation({
    mutationFn: (operationId: string) =>
      addAdminWalletCredit({
        data: {
          id: operationId,
          organizationId,
          amount: parsed,
          expectedRate: currency === "IRR" ? (rate ?? undefined) : undefined,
          currency,
        },
      }),
    onSuccess: () => {
      setAmount("");
      setId("");
      onSaved();
    },
  });
  return (
    <details className="mt-1 min-w-44">
      <summary className="link cursor-pointer">افزایش موجودی</summary>
      <form
        className="mt-2 grid gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (save.isPending || !credits) return;
          const operationId = id || crypto.randomUUID();
          setId(operationId);
          save.mutate(operationId);
        }}
      >
        <span className="text-xs">کیف پول {organizationName}</span>
        <select
          className="select select-sm"
          aria-label="واحد مبلغ"
          value={currency}
          disabled={save.isPending}
          onChange={(event) => {
            setCurrency(event.target.value === "IRR" ? "IRR" : "USD");
            setId("");
            save.reset();
          }}
        >
          <option value="USD">دلار</option>
          <option value="IRR" disabled={!rate}>
            ریال
          </option>
        </select>
        <p className="text-xs">
          {rate
            ? `هر دلار ${rate.toLocaleString("fa-IR")} ریال`
            : "نرخ ریال در دسترس نیست. از بخش «تنظیم نرخ ریال» نرخ دستی وارد کنید."}
        </p>
        <input
          className="input input-sm w-full"
          aria-label="مبلغ افزایش"
          type="text"
          inputMode={currency === "IRR" ? "numeric" : "decimal"}
          dir="ltr"
          required
          value={amount}
          disabled={save.isPending}
          onChange={(event) => {
            setAmount(event.target.value);
            setId("");
            save.reset();
          }}
        />
        {amount && (
          <div className="text-xs leading-6">
            {credits ? (
              <>
                {credits.toLocaleString("fa-IR")} اعتبار ·{" "}
                <bdi>{usd(credits / creditsPerDollar)}</bdi>
                {rate
                  ? " · " + walletLabel(credits / creditsPerDollar, rate)
                  : ""}
              </>
            ) : (
              "مبلغ معتبر و معادل حداقل یک اعتبار وارد کنید."
            )}
          </div>
        )}
        <button
          className="btn btn-primary btn-sm"
          type="submit"
          disabled={save.isPending || !credits}
        >
          ثبت افزایش اعتبار
        </button>
        {save.isSuccess && <p role="status">اعتبار اضافه شد.</p>}
        {save.isError && (
          <p role="alert">{getStandardErrorMessage(save.error)}</p>
        )}
      </form>
    </details>
  );
}
