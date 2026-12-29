import { pgTable, index, text, integer } from "drizzle-orm/pg-core";
import { user } from "./better-auth-schema";
export const supportCases = pgTable("support_cases", {
  id: text("id").primaryKey(),
  customer: text("customer")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  category: text("category").notNull(),
  status: text("status").notNull(),
  assigned: text("assigned").notNull(),
  reference: text("reference").notNull(),
  updated: text("updated").notNull(),
  version: integer("version").notNull(),
});
export const spendCaps = pgTable("spend_caps", {
  id: text("id").primaryKey(),
  org: text("org").notNull(),
  scope: text("scope").notNull(),
  subject: text("subject").notNull(),
  amount: integer("amount").notNull(),
});
export const spendHolds = pgTable("spend_holds", {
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
export const productDays = pgTable("product_days", {
  id: text("id").primaryKey(),
  uid: identity("uid"),
  kind: text("kind").notNull(),
  at: text("at").notNull(),
});
export const growthExclusions = pgTable("growth_exclusions", {
  uid: identity("uid").primaryKey(),
});
export const directoryViews = pgTable(
  "directory_views",
  {
    id: text("id").primaryKey(),
    owner: identity("owner"),
    name: text("name").notNull(),
    filters: text("filters").notNull(),
  },
  (t) => [index("directory_views_owner_idx").on(t.owner)],
);
