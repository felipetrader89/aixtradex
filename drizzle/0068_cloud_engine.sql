-- 2026-12-17: Ai X Cloud - motor de sinais na nuvem (fase SOMBRA: anota o que publicaria e compara com o motor do MT4)
CREATE TABLE IF NOT EXISTS "cloud_engine_signals" (
  "id" serial PRIMARY KEY,
  "method" text NOT NULL,
  "symbol" text NOT NULL,
  "side" integer NOT NULL,
  "entry" numeric(18, 6) NOT NULL,
  "sl" numeric(18, 6) NOT NULL,
  "tp1" numeric(18, 6) NOT NULL,
  "tp2" numeric(18, 6) NOT NULL,
  "tp3" numeric(18, 6) NOT NULL,
  "tp4" numeric(18, 6),
  "tp5" numeric(18, 6),
  "bar_key" text NOT NULL UNIQUE,
  "mode" text DEFAULT 'shadow' NOT NULL,
  "note" text,
  "matched_signal_id" integer,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cloud_engine_signals_created_idx" ON "cloud_engine_signals" ("created_at");
