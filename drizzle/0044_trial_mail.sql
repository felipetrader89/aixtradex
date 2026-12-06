ALTER TABLE "licenses" ADD COLUMN IF NOT EXISTS "trial_mail" text[] DEFAULT '{}'::text[] NOT NULL;
