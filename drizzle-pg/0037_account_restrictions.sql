CREATE TABLE "account_restrictions" (
 "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
 "scope" text NOT NULL,
 "changed_by" text NOT NULL,
 "changed_at" text NOT NULL,
 PRIMARY KEY ("user_id", "scope")
);
