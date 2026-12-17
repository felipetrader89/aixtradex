-- 2026-12-17: Ai X Cloud - contas da plataforma Exness operadas pelo servidor pela API de negociação (chave privada criptografada)
CREATE TABLE IF NOT EXISTS "cloud_accounts" (
  "id" serial PRIMARY KEY,
  "user_id" uuid REFERENCES "users"("id") ON DELETE cascade,
  "broker" text DEFAULT 'exness' NOT NULL,
  "account_id" text NOT NULL UNIQUE,
  "label" text,
  "gateway" text NOT NULL,
  "api_key" text NOT NULL,
  "key_box" text NOT NULL,
  "access_point" text,
  "is_demo" boolean,
  "currency" text,
  "leverage" text,
  "status" text DEFAULT 'ok' NOT NULL,
  "last_error" text,
  "last_check_at" timestamp with time zone,
  "state" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cloud_accounts_user_idx" ON "cloud_accounts" ("user_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "cloud_events" (
  "id" serial PRIMARY KEY,
  "cloud_account_id" integer NOT NULL REFERENCES "cloud_accounts"("id") ON DELETE cascade,
  "kind" text NOT NULL,
  "ok" boolean NOT NULL,
  "detail" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cloud_events_acc_idx" ON "cloud_events" ("cloud_account_id", "created_at");
