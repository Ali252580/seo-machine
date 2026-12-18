CREATE TABLE IF NOT EXISTS "wallet_rate" (
  "id" integer PRIMARY KEY CHECK ("id" = 1),
  "rials" integer CHECK ("rials" BETWEEN 1 AND 1000000000),
  "updated_by" text NOT NULL,
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
