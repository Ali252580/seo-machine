CREATE TABLE "wallet_checks" (
  "day" text PRIMARY KEY NOT NULL,
  "checked_at" text NOT NULL,
  "origin" text NOT NULL,
  "total" integer NOT NULL,
  "unknown" integer NOT NULL,
  "issues" text NOT NULL
);
