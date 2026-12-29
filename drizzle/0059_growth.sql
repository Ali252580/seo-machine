CREATE TABLE "product_days" ("id" text PRIMARY KEY NOT NULL, "uid" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE, "kind" text NOT NULL, "at" text NOT NULL);
--> statement-breakpoint
CREATE TABLE "growth_exclusions" ("uid" text PRIMARY KEY NOT NULL REFERENCES "user"("id") ON DELETE CASCADE);
--> statement-breakpoint
CREATE TABLE "directory_views" ("id" text PRIMARY KEY NOT NULL, "owner" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE, "name" text NOT NULL, "filters" text NOT NULL);
--> statement-breakpoint
CREATE INDEX "directory_views_owner_idx" ON "directory_views" ("owner");
