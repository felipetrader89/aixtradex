ALTER TABLE "virtual_accounts" ADD COLUMN IF NOT EXISTS "symbols" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "virtual_accounts" ADD COLUMN IF NOT EXISTS "methods" text[] DEFAULT '{}'::text[] NOT NULL;
