-- 2026-12-17: Ai X Cloud - cada parte de sinal executada numa conta da nuvem (uma posição por alvo)
CREATE TABLE IF NOT EXISTS "cloud_trades" (
  "id" serial PRIMARY KEY,
  "cloud_account_id" integer NOT NULL REFERENCES "cloud_accounts"("id") ON DELETE cascade,
  "signal_id" integer NOT NULL,
  "part" integer NOT NULL,
  "instrument" text NOT NULL,
  "side" integer NOT NULL,
  "volume" text NOT NULL,
  "sl" text,
  "tp" text,
  "idem" text NOT NULL UNIQUE,
  "operation_id" text,
  "position_id" text,
  "status" text DEFAULT 'sending' NOT NULL,
  "error" text,
  "profit" numeric(14, 2),
  "opened_at" timestamp with time zone,
  "closed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "cloud_trades_acc_sig_part_uq" ON "cloud_trades" ("cloud_account_id", "signal_id", "part");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cloud_trades_status_idx" ON "cloud_trades" ("cloud_account_id", "status");
