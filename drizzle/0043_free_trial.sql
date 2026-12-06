ALTER TABLE "licenses" ADD COLUMN IF NOT EXISTS "free_trial" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "licenses" ADD COLUMN IF NOT EXISTS "trial_started_at" timestamp with time zone;
