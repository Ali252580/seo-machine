ALTER TABLE billing_payments ADD COLUMN verified_at text;
--> statement-breakpoint
ALTER TABLE billing_payments ADD COLUMN settled_at text;
--> statement-breakpoint
ALTER TABLE billing_payments ADD COLUMN refunded_at text;
--> statement-breakpoint
ALTER TABLE billing_payments ADD COLUMN balance_after integer;
--> statement-breakpoint
ALTER TABLE billing_payments ADD COLUMN payment_kind text;
--> statement-breakpoint
ALTER TABLE billing_payments ADD COLUMN rate_rials integer;
--> statement-breakpoint
ALTER TABLE billing_payments ADD COLUMN rate_source text;
--> statement-breakpoint
ALTER TABLE billing_payments ADD COLUMN quoted_at text;
--> statement-breakpoint
ALTER TABLE billing_payments ADD COLUMN quote_expires_at text;
--> statement-breakpoint
ALTER TABLE billing_payments ADD COLUMN receipt text;
--> statement-breakpoint
CREATE INDEX payment_settled_idx ON billing_payments(settled_at, id);
--> statement-breakpoint
CREATE INDEX payment_review_idx ON billing_payments(status, verified_at);
--> statement-breakpoint
ALTER TABLE billing_payments ADD COLUMN retry_at text;
--> statement-breakpoint
ALTER TABLE billing_payments ADD COLUMN settlement_attempts integer NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE billing_settlements (
 payment_id text PRIMARY KEY REFERENCES billing_payments(id) ON DELETE CASCADE,
 organization_id text NOT NULL, amount_credits integer NOT NULL CHECK(amount_credits > 0),
 balance_after integer NOT NULL CHECK(balance_after >= amount_credits), settled_at text NOT NULL
);
