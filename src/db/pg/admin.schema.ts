import { pgTable, text, integer } from "drizzle-orm/pg-core";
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
