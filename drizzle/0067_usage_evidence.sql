ALTER TABLE billing_usage ADD COLUMN tariff text;
--> statement-breakpoint
ALTER TABLE billing_usage ADD COLUMN device text;
--> statement-breakpoint
ALTER TABLE billing_usage ADD COLUMN estimated_credits integer;
--> statement-breakpoint
CREATE INDEX usage_actor_time_idx ON billing_usage(user_id,created_at,id);
--> statement-breakpoint
CREATE INDEX usage_time_idx ON billing_usage(created_at,id);
--> statement-breakpoint
CREATE INDEX usage_project_time_idx ON billing_usage(project_id,created_at);
--> statement-breakpoint
CREATE INDEX usage_service_time_idx ON billing_usage(provider,created_at);
--> statement-breakpoint
CREATE INDEX hold_org_expiry_idx ON spend_holds(org,expires);
--> statement-breakpoint
CREATE TABLE billing_reversals (
 payment_id text PRIMARY KEY REFERENCES billing_payments(id) ON DELETE CASCADE,
 organization_id text NOT NULL, amount_credits integer NOT NULL CHECK(amount_credits>0),
 balance_after integer NOT NULL CHECK(balance_after>=0), reference text NOT NULL UNIQUE,
 event_id text NOT NULL UNIQUE, created_at text NOT NULL
);
--> statement-breakpoint
CREATE INDEX reversal_org_date ON billing_reversals(organization_id,created_at);
--> statement-breakpoint
ALTER TABLE support_cases ADD COLUMN priority text;
--> statement-breakpoint
ALTER TABLE support_cases ADD COLUMN due_date text;
--> statement-breakpoint
ALTER TABLE wallet_checks ADD COLUMN stats text;
