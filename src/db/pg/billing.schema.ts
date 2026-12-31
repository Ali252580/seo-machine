import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { organization } from "./better-auth-schema";

// See src/db/pg/app.schema.ts for why timestamps are ISO-8601 UTC text.
const isoNow = sql`to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

export const billingCustomerStatus = pgTable("billing_customer_status", {
  organizationId: text("organization_id")
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  isPaying: boolean("is_paying").notNull().default(false),
  paidPlanId: text("paid_plan_id"),
  paidPlanStatus: text("paid_plan_status"),
  creditBalance: integer("credit_balance").notNull().default(1000),
  // NULL identifies wallets predating the opening snapshot.
  openingCredits: integer("opening_credits"),
  // Full Autumn customer payload — escape hatch for any field we don't flatten,
  // queryable via json_extract so we never have to widen this table.
  customerJson: text("customer_json").notNull(),
  syncedAt: text("synced_at").notNull(),
  createdAt: text("created_at").notNull().default(isoNow),
  updatedAt: text("updated_at").notNull().default(isoNow),
});

export const billingPayments = pgTable(
  "billing_payments",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    provider: text("provider", {
      enum: ["nextpay", "zarinpal", "usdt_trc20", "admin_credit"],
    }).notNull(),
    status: text("status", {
      enum: ["quoted", "pending", "verified", "credited", "failed"],
    })
      .notNull()
      .default("pending"),
    amountCredits: integer("amount_credits").notNull(),
    amountIrt: integer("amount_irt"),
    amountUsdtMicros: integer("amount_usdt_micros"),
    retryAt: text("retry_at"),
    settlementAttempts: integer("settlement_attempts").notNull().default(0),
    verifiedAt: text("verified_at"),
    settledAt: text("settled_at"),
    refundedAt: text("refunded_at"),
    balanceAfter: integer("balance_after"),
    paymentKind: text("payment_kind"),
    rateRials: integer("rate_rials"),
    rateSource: text("rate_source"),
    quotedAt: text("quoted_at"),
    quoteExpiresAt: text("quote_expires_at"),
    receipt: text("receipt"),
    providerRef: text("provider_ref"),
    createdAt: text("created_at").notNull().default(isoNow),
    updatedAt: text("updated_at").notNull().default(isoNow),
  },
  (table) => [
    index("payment_settled_idx").on(table.settledAt, table.id),
    index("payment_review_idx").on(table.status, table.verifiedAt),
    index("billing_payments_organization_created_idx").on(
      table.organizationId,
      table.createdAt,
    ),
    uniqueIndex("billing_payments_provider_ref_idx").on(
      table.provider,
      table.providerRef,
    ),
  ],
);

export const billingSettlements = pgTable("billing_settlements", {
  paymentId: text("payment_id")
    .primaryKey()
    .references(() => billingPayments.id, { onDelete: "cascade" }),
  organizationId: text("organization_id").notNull(),
  amountCredits: integer("amount_credits").notNull(),
  balanceAfter: integer("balance_after").notNull(),
  settledAt: text("settled_at").notNull(),
});
export const billingUsage = pgTable(
  "billing_usage",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    projectId: text("project_id"),
    feature: text("feature").notNull(),
    provider: text("provider").notNull(),
    tariff: text("tariff"),
    device: text("device"),
    estimatedCredits: integer("estimated_credits"),
    rawCostMicros: integer("raw_cost_micros").notNull(),
    chargedCredits: integer("charged_credits").notNull(),
    balanceAfter: integer("balance_after").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("usage_actor_time_idx").on(table.userId, table.createdAt, table.id),
    index("usage_time_idx").on(table.createdAt, table.id),
    index("usage_project_time_idx").on(table.projectId, table.createdAt),
    index("usage_service_time_idx").on(table.provider, table.createdAt),
    index("billing_usage_org_created_idx").on(
      table.organizationId,
      table.createdAt,
    ),
  ],
);

export const billingReversals = pgTable(
  "billing_reversals",
  {
    paymentId: text("payment_id")
      .primaryKey()
      .references(() => billingPayments.id, { onDelete: "cascade" }),
    organizationId: text("organization_id").notNull(),
    amountCredits: integer("amount_credits").notNull(),
    balanceAfter: integer("balance_after").notNull(),
    reference: text("reference").notNull().unique(),
    eventId: text("event_id").notNull().unique(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("reversal_org_date").on(t.organizationId, t.createdAt)],
);
