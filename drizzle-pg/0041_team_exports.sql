CREATE TABLE "ownership_requests" ("org" text PRIMARY KEY NOT NULL REFERENCES "organization"("id") ON DELETE CASCADE, "id" text NOT NULL, "source" text NOT NULL REFERENCES "member"("id") ON DELETE CASCADE, "recipient" text NOT NULL REFERENCES "member"("id") ON DELETE CASCADE, "expires" text NOT NULL);
--> statement-breakpoint
CREATE TABLE "directory_exports" ("id" text PRIMARY KEY NOT NULL, "owner" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE, "scope" text NOT NULL, "status" text NOT NULL, "expires" text NOT NULL, "total" integer NOT NULL);
--> statement-breakpoint
CREATE INDEX "directory_exports_owner_idx" ON "directory_exports" ("owner","expires");
--> statement-breakpoint
CREATE TABLE "directory_parts" ("id" text PRIMARY KEY NOT NULL, "job" text NOT NULL REFERENCES "directory_exports"("id") ON DELETE CASCADE, "body" text NOT NULL);
--> statement-breakpoint
CREATE TABLE "invite_budget" ("id" text PRIMARY KEY NOT NULL,"day" text NOT NULL,"used" integer NOT NULL,"cap" integer NOT NULL,CONSTRAINT "invite_daily_cap" CHECK ("used" <= "cap"));
