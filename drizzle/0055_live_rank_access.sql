CREATE TABLE "live_rank_grants" (
  "user_id" text PRIMARY KEY NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "granted_by" text NOT NULL,
  "granted_at" text NOT NULL
);
