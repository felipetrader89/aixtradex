ALTER TABLE "push_subscriptions" ADD COLUMN IF NOT EXISTS "scope" text DEFAULT 'client' NOT NULL;
