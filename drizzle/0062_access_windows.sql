ALTER TABLE "account_restrictions" ADD COLUMN "expires_at" text;
--> statement-breakpoint
ALTER TABLE "account_restrictions" ADD COLUMN "resume_at" text;
--> statement-breakpoint
ALTER TABLE "live_rank_grants" ADD COLUMN "expires_at" text;
--> statement-breakpoint
ALTER TABLE "live_rank_grants" ADD COLUMN "resume_at" text;
