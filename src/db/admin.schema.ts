import { projects } from "./app.schema";
import { sqliteTable, integer, text, index } from "drizzle-orm/sqlite-core";
import { user, member, organization } from "./better-auth-schema";
export const adminStaff = sqliteTable("admin_staff", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  role: text("role", { enum: ["support", "finance"] }).notNull(),
});
export const adminLocks = sqliteTable("admin_locks", {
  target: text("target").primaryKey(),
  stamp: text("stamp").notNull(),
});
export const adminEvents = sqliteTable(
  "admin_events",
  {
    id: text("id").primaryKey(),
    actor: text("actor").notNull(),
    action: text("action").notNull(),
    target: text("target").notNull(),
    details: text("details"),
    reason: text("reason").notNull(),
    previous: text("previous").notNull(),
    result: text("result").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("admin_events_created_idx").on(t.createdAt)],
);

export const supportCases = sqliteTable("support_cases", {
  id: text("id").primaryKey(),
  customer: text("customer")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  priority: text("priority"),
  dueDate: text("due_date"),
  category: text("category").notNull(),
  status: text("status").notNull(),
  assigned: text("assigned").notNull(),
  reference: text("reference").notNull(),
  updated: text("updated").notNull(),
  version: integer("version").notNull(),
});
export const spendCaps = sqliteTable("spend_caps", {
  id: text("id").primaryKey(),
  org: text("org").notNull(),
  scope: text("scope").notNull(),
  subject: text("subject").notNull(),
  amount: integer("amount").notNull(),
});
export const spendHolds = sqliteTable("spend_holds", {
  id: text("id").primaryKey(),
  org: text("org").notNull(),
  actor: text("actor").notNull(),
  project: text("project"),
  amount: integer("amount").notNull(),
  expires: text("expires").notNull(),
});

const identity = (key: string) =>
  text(key)
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });
export const productDays = sqliteTable("product_days", {
  id: text("id").primaryKey(),
  uid: identity("uid"),
  kind: text("kind").notNull(),
  at: text("at").notNull(),
});
export const growthExclusions = sqliteTable("growth_exclusions", {
  uid: identity("uid").primaryKey(),
});
export const directoryViews = sqliteTable(
  "directory_views",
  {
    id: text("id").primaryKey(),
    owner: identity("owner"),
    name: text("name").notNull(),
    filters: text("filters").notNull(),
  },
  (t) => [index("directory_views_owner_idx").on(t.owner)],
);

export const ownershipRequests = sqliteTable("ownership_requests", {
  org: text("org")
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  id: text("id").notNull(),
  source: text("source")
    .notNull()
    .references(() => member.id, { onDelete: "cascade" }),
  recipient: text("recipient")
    .notNull()
    .references(() => member.id, { onDelete: "cascade" }),
  expires: text("expires").notNull(),
});
export const directoryExports = sqliteTable(
  "directory_exports",
  {
    id: text("id").primaryKey(),
    owner: identity("owner"),
    scope: text("scope").notNull(),
    status: text("status").notNull(),
    expires: text("expires").notNull(),
    total: integer("total").notNull(),
  },
  (t) => [index("directory_exports_owner_idx").on(t.owner, t.expires)],
);
export const directoryParts = sqliteTable("directory_parts", {
  id: text("id").primaryKey(),
  job: text("job")
    .notNull()
    .references(() => directoryExports.id, { onDelete: "cascade" }),
  body: text("body").notNull(),
});

export const inviteBudget = sqliteTable("invite_budget", {
  id: text("id").primaryKey(),
  day: text("day").notNull(),
  used: integer("used").notNull(),
  cap: integer("cap").notNull(),
});

export const projectGuests = sqliteTable(
  "project_guests",
  {
    uid: identity("uid").primaryKey(),
    id: text("id").notNull(),
    org: text("org")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    project: text("project")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    domain: text("domain").notNull(),
    email: text("email").notNull(),
    expires: text("expires").notNull(),
  },
  (t) => [index("project_guests_org_idx").on(t.org, t.project)],
);

export const walletChecks = sqliteTable("wallet_checks", {
  day: text("day").primaryKey().notNull(),
  checkedAt: text("checked_at").notNull(),
  origin: text("origin").notNull(),
  total: integer("total").notNull(),
  unknown: integer("unknown").notNull(),
  stats: text("stats"),
  issues: text("issues").notNull(),
});
