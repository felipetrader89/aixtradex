ALTER TABLE "signal_settings" ADD COLUMN IF NOT EXISTS "methods" text[] DEFAULT '{}'::text[] NOT NULL;
--> statement-breakpoint
ALTER TABLE "signal_settings" ADD COLUMN IF NOT EXISTS "symbols" text[] DEFAULT '{}'::text[] NOT NULL;
