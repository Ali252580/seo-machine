CREATE TABLE "visibility_records" (
 "id" text PRIMARY KEY NOT NULL,
 "organization_id" text NOT NULL REFERENCES "organization"("id") ON DELETE CASCADE,
 "project_id" text NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
 "host" text NOT NULL, "kind" text NOT NULL, "key" text NOT NULL,
 "version" integer NOT NULL, "payload" text NOT NULL, "actor" text NOT NULL, "created_at" text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "visibility_key" ON "visibility_records" ("project_id","organization_id","host","key");
--> statement-breakpoint
CREATE INDEX "visibility_history" ON "visibility_records" ("project_id","kind","created_at");
