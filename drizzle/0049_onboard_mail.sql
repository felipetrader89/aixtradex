ALTER TABLE "licenses" ADD COLUMN IF NOT EXISTS "onboard_mail" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "licenses" ADD COLUMN IF NOT EXISTS "onboard_mail_at" timestamp with time zone;
