import { sqliteTable, text, index } from "drizzle-orm/sqlite-core";
import { user } from "./better-auth-schema";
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
