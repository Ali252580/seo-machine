import { describe, expect, it } from "vitest";
import { filterAdminBilling } from "./filterAdminBilling";

const data = {
  users: [],
  workspaces: [
    {
      id: "one",
      name: "Shared",
      ownerEmail: "owner@example.com",
      memberEmails: [],
      createdAt: new Date(0).toISOString(),
      memberCount: 1,
      projectCount: 3,
      projectMatch: true,
      walletExists: false,
      plan: null,
      balanceUsd: 0,
      topupsUsd: 0,
      successfulPayments: 0,
      usageUsd: 0,
    },
  ],
  projects: ["first", "second", "Default"].map((name) => ({
    name,
    organizationId: "one",
    domain: name === "Default" ? null : name + ".example.com",
    id: name,
    createdAt: new Date(0).toISOString(),
    archivedAt: null,
    analyticsPropertyId: null,
    health: undefined,
    rankTracking: null,
    analyticsProperty: null,
    searchConsoleSite: null,
  })),
  usage: [],
  payments: [],
} satisfies Parameters<typeof filterAdminBilling>[0];

describe("admin project search", () => {
  it("finds a displayed Analytics ID even without a property name", () => {
    const projects = data.projects.map((p, i) => ({
      ...p,
      analyticsPropertyId: i === 1 ? "4257138" : null,
    }));
    expect(
      filterAdminBilling({ ...data, projects }, "4257138").visibleProjects,
    ).toEqual([projects[1]]);
  });
  it.each(["first.example.com", "SECOND.example.com"])(
    "isolates %s without hiding its workspace",
    (domain) => {
      const result = filterAdminBilling(data, domain);
      expect(result.visibleProjects.map((p) => p.domain)).toEqual([
        domain.toLowerCase(),
      ]);
      expect(result.visibleWorkspaces).toHaveLength(1);
    },
  );
  it.each(["owner@example.com", "Shared", ""])(
    "keeps all projects for %s",
    (term) => {
      expect(filterAdminBilling(data, term).visibleProjects).toHaveLength(3);
    },
  );
  it.each([
    "first.example.com",
    "https://www.first.example.com/path",
    "پیش‌فرض",
  ])("keeps the associated workspace for %s", (q) => {
    const result = filterAdminBilling(data, q);
    expect(result.visibleProjects).toHaveLength(1);
    expect(result.visibleWorkspaces).toHaveLength(1);
  });
  it("matches the displayed Persian default name", () => {
    expect(
      filterAdminBilling(data, "پیش‌فرض").visibleProjects.map((p) => p.name),
    ).toEqual(["Default"]);
  });
});
