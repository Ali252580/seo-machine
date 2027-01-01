vi.mock("@/serverFunctions/finance", () => ({}));
vi.mock("@/serverFunctions/recovery", () => ({
  changeRecovery: vi.fn(),
  fetchWalletAlerts: vi.fn(),
}));
vi.mock("@/serverFunctions/projectGuest", () => ({
  editProjectGuest: vi.fn(),
}));
vi.mock("@/serverFunctions/teamAdmin", () => ({
  queueDirectoryExport: vi.fn(),
  fetchDirectoryExport: vi.fn(),
  updateTeam: vi.fn(),
}));
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { AdminBillingPage } from "./AdminPage";

let hash = "";
let searchStr = "";
const overview = vi.hoisted(() => vi.fn<() => unknown>());
vi.mock("@tanstack/react-router", () => ({
  useLocation: ({ select }: { select: (l: object) => string }) =>
    select({ hash, pathname: "/admin/billing", searchStr }),
  Link: ({
    hash: target,
    children,
    activeOptions,
    "aria-current": current,
  }: {
    activeOptions?: { includeHash?: boolean };
    "aria-current"?: "page";
    hash: string;
    children: React.ReactNode;
  }) =>
    createElement(
      "a",
      {
        href: "#" + target,
        "aria-current": current,
        "data-match-hash": activeOptions?.includeHash,
      },
      children,
    ),
  createFileRoute: () => (options: unknown) => ({ options }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) =>
    queryKey[2] === "wallet-alerts"
      ? { isPending: true }
      : queryKey[2] === "views"
        ? { data: [] }
        : queryKey[0] === "platform-admin-billing"
          ? overview()
          : { isPending: true },
  useQueryClient: () => ({}),
  useMutation: () => ({}),
}));
vi.mock("@/lib/auth-client", () => ({
  useSession: () => ({ data: { user: { id: "admin" } } }),
  signOutAndRedirect: vi.fn(),
}));
vi.mock("@/lib/auth-mode", () => ({ isHostedClientAuthMode: () => true }));
vi.mock("@/serverFunctions/accountAccess", () => ({
  setAccountAccess: vi.fn(),
}));
vi.mock("@/serverFunctions/liveRank", () => ({ setLiveAccess: vi.fn() }));
vi.mock("@/serverFunctions/growth", () => ({
  getViews: vi.fn(),
  changeView: vi.fn(),
  getGrowth: vi.fn(),
  changeExclusion: vi.fn(),
}));
vi.mock("@/serverFunctions/customerOps", () => ({
  changeTicket: vi.fn(),
  changeLimit: vi.fn(),
}));
vi.mock("@/serverFunctions/admin-speed", () => ({
  getPageSpeedLimits: vi.fn(),
  setPageSpeedLimits: vi.fn(),
}));
vi.mock("@/serverFunctions/admin-billing", () => ({}));
vi.mock("@/client/features/billing/admin-queries", () => ({}));
vi.mock("@/client/features/billing/AdminSeoSkills", () => ({
  AdminSeoSkills: () => null,
}));
vi.mock("@/client/features/billing/WalletRateSettings", () => ({
  WalletRateSettings: () => null,
}));
vi.mock("@/client/features/billing/OpenAIProjects", () => ({
  OpenAIProjects: () => null,
}));

const render = () => renderToStaticMarkup(createElement(AdminBillingPage));
const row = (id: string, difference: number) => ({
  id,
  name: id,
  members: [],
  ledger: {
    balance: 1000 + difference,
    expected: 1000,
    difference,
    opening: 1000,
    debits: 0,
    credits: 0,
    source: "recorded",
  },
});
it("shows both kinds of discrepancies before matching wallets", () => {
  hash = "admin-reconciliation";
  overview.mockReturnValue({
    data: {
      reconciliation: [row("ok", 0), row("extra", 5), row("short", -20)],
      unassigned: [],
    },
  });
  const html = render();
  hash = "";
  expect(html).toContain("کسری");
  expect(html).toContain("مازاد");
  expect(html.match(/scope="col"/g)).toHaveLength(8);
  expect(html.match(/class="admin-field-name"/g)).toHaveLength(24);
  expect(html).toContain("ماندهٔ محاسبه‌شده");
  expect(html).toContain('href="#admin-reconciliation" aria-current="page"');
  expect(html.indexOf("/short?tab=usage")).toBeLessThan(
    html.indexOf("/extra?tab=usage"),
  );
  expect(html.indexOf("/extra?tab=usage")).toBeLessThan(
    html.indexOf("/ok?tab=usage"),
  );
});

it("does not render a cached billing overview when access is denied", () => {
  overview.mockReturnValue({
    isError: true,
    error: new Error("FORBIDDEN"),
    data: { workspaces: [] },
  });
  const html = render();
  expect(html).toContain("دسترسی به پنل مدیریت برقرار نیست");
  expect(html).not.toContain("admin-accounts");
  expect(html).toContain("خروج و ورود با حساب دیگر");
  expect(html).toContain("بررسی دوبارهٔ دسترسی");
});
it("offers login instead of role errors for an expired session", () => {
  overview.mockReturnValue({
    isError: true,
    error: new Error("UNAUTHENTICATED"),
    data: { workspaces: [] },
  });
  const html = render();
  expect(html).toContain("ورود دوباره");
  expect(html).not.toContain("خروج و ورود");
  expect(html).not.toContain("admin-accounts");
});

it("renders the overview, workspace controls, and ledger under the original navigation targets", () => {
  const base = {
    summary: {
      users: 1,
      organizations: 1,
      activeProjects: 0,
      connectedProjects: 0,
      totalBalanceUsd: 12,
      salesUsd: 0,
      manualCreditsUsd: 0,
      successfulPayments: 0,
    },
    report: {
      rawCostUsd: 0,
      chargedUsd: 0,
      marginUsd: 0,
      paidIrt: 0,
      paidUsdt: 0,
      packages: [],
      byFeature: [],
      byProvider: [],
    },
    projects: [],
    payments: [],
    usage: [],
    usageCount: 0,
    workspaces: [
      {
        id: "w1",
        name: "Team",
        ownerEmail: "admin@example.com",
        memberEmails: ["admin@example.com"],
        memberCount: 2,
        projectCount: 0,
        walletExists: true,
        balanceUsd: 12,
        topupsUsd: 0,
        successfulPayments: 0,
        usageUsd: 0,
      },
    ],
    users: [
      {
        milestones: [],
        id: "u1",
        email: "admin@example.com",
        name: "Admin",
        workspaces: [{ id: "w1", name: "Team", role: "owner" }],
        usageUsd: 0,
        calls: 0,
        createdAt: "2026-01-01T00:00:00Z",
      },
    ],
  };
  const directory = {
    view: "users",
    page: 1,
    pages: 1,
    total: 1,
    counts: { all: 1, used: 0, unused: 1, empty: 1 },
    q: "",
    group: "all",
    role: "all",
    order: "new",
    status: "all",
  };
  const page = {
    ...base,
    range: { from: "2026-01-01", to: "2026-01-30" },
    directory,
    sessions: [],
    users: [
      { ...base.users[0], staffRole: "user", blocked: [], emailVerified: true },
    ],
  };
  overview.mockReturnValue({ data: page });
  const html = render();
  expect(html).toContain('id="admin-users"');
  expect(html).toContain("/admin/users/u1?");
  expect(html).toContain('aria-label="فهرست کاربران"');
  expect(html.match(/scope="col"/g)).toHaveLength(6);
  expect(html).toContain('aria-controls="customer-tools-0"');
  expect(html).toContain('id="customer-tools-0"');
  expect(html).toContain('aria-label="نماهای ذخیره‌شده"');
  expect(html).toContain('aria-label="خروجی آماری CSV"');
  overview.mockReturnValue({
    data: {
      ...page,
      directory: {
        ...directory,
        view: "organizations",
        q: "team",
        page: 2,
        pages: 3,
      },
    },
  });
  const orgs = render();
  expect(orgs).toContain('aria-label="فهرست سازمان‌ها"');
  expect(orgs).toMatch(/\/admin\/organizations\/w1\?q=team[^"]*page=2/);
  expect(orgs).not.toContain("customer-tools-0");
  overview.mockReturnValue({
    data: {
      ...page,
      users: [],
      directory: { ...directory, q: "missing", total: 0 },
    },
  });
  const empty = render();
  expect(empty).toContain("نتیجه‌ای با این فیلترها پیدا نشد.");
  expect(empty).toContain("پاک کردن فیلترها");
  expect(empty).not.toContain('aria-label="فهرست کاربران"');
  overview.mockReturnValue({
    data: {
      ...page,
      directory: { ...directory, id: "u1", q: "example" },
      runs: [],
      actors: [],
      invites: [],
    },
  });
  searchStr = "?page=3&q=example";
  const profile = render();
  searchStr = "";
  expect(profile).toMatch(/\/admin\/users\?q=example[^"]*page=3/);
  expect(profile).toMatch(/page=3[^"]*tab=projects/);
  expect(profile).toContain("عضویت‌ها");
  expect(profile).toContain('aria-label="بخش‌های پرونده"');
  expect(profile).toContain('aria-label="کپی شناسه"');
  expect(profile).toContain("موجودی اکانت");
  expect(profile).toContain("مصرف شخصی");
  overview.mockReturnValue({ data: base });
  expect(html).not.toContain("دفتر مصرف");
  expect(html).toContain("افزایش موجودی");
  expect(html).toContain("مشخصات و دسترسی");
  expect(html).toContain("مدیریت کاربران");
  expect(html).toContain('aria-controls="directory-options"');
  expect(html).toContain('id="admin-sections"');
  expect(html.match(/data-match-hash="true"/g)).toHaveLength(13);
  expect(html).toContain("موجودی اکانت مشترک");
  expect(html).toContain("بدون پروژهٔ فعال");
  expect(html).toContain("بیشترین مصرف");
  for (const id of [
    "health",
    "report",
    "api",
    "accounts",

    "projects",
    "usage",
    "payments",
    "history",
    "skills",
  ]) {
    hash = "admin-" + id;
    expect(html).toContain('href="#' + hash + '"');
    const section = render();
    expect(section).toContain('<main id="' + hash + '"');
    expect(section.split('id="' + hash + '"')).toHaveLength(2);
    expect(section).toContain('href="#' + hash + '" aria-current="page"');
    expect(section.match(/aria-current="page"/g)).toHaveLength(1);
    if (id === "projects") {
      expect(section).toContain('aria-label="وضعیت اتصال گوگل"');
      expect(section).toContain('aria-label="وضعیت پروژه"');
    }
    if (id === "accounts")
      expect(section.match(/aria-label="مبلغ افزایش"/g)).toHaveLength(1);
    if (id === "report")
      expect(section).toContain("در این بازه مصرفی ثبت نشده است.");
  }
  expect(html).toContain('href="#workspace-w1"');
  expect(html).toContain("$12.00");
  hash = "workspace-w1";
  expect(render()).toContain("افزایش موجودی");
  hash = "admin-rate";
  expect(render()).toContain("افزایش موجودی");
  expect(html.match(/aria-label="ردیابی رتبه زنده برای/g)).toHaveLength(1);
  expect(html).not.toContain("ردیابی خاموش");
  expect(html).toContain("غیرفعال‌کردن حساب");
  expect(html).toContain("دسترسی قابلیت‌ها");
  expect(html).toContain("فرصت‌های رشد سریع");
  hash = "admin-usage";
  expect(render()).toContain("خروجی CSV مصرف");
  hash = "";
});
