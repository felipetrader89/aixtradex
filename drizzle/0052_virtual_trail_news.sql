ALTER TABLE "virtual_accounts" ADD COLUMN IF NOT EXISTS "trail_mode" text DEFAULT 'half' NOT NULL;--> statement-breakpoint
ALTER TABLE "virtual_accounts" ADD COLUMN IF NOT EXISTS "news_filter" boolean DEFAULT false NOT NULL;
