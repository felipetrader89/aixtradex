ALTER TABLE "licenses" ADD COLUMN IF NOT EXISTS "extra_slots" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "licenses" ADD COLUMN IF NOT EXISTS "extra_slots_until" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "licenses" ADD COLUMN IF NOT EXISTS "extra_accounts" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "addon" text;
--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "qty" integer DEFAULT 1 NOT NULL;
