ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "referred_by" uuid;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "referred_at" timestamp with time zone;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "affiliates" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"payout_network" text,
	"payout_address" text,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "affiliates_code_uq" ON "affiliates" USING btree ("code");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "commissions" (
	"id" serial PRIMARY KEY NOT NULL,
	"order_id" uuid NOT NULL,
	"beneficiary_id" uuid NOT NULL,
	"buyer_id" uuid NOT NULL,
	"level" integer NOT NULL,
	"plan" text NOT NULL,
	"base_usd" numeric(12, 2) NOT NULL,
	"pct" numeric(5, 2) NOT NULL,
	"amount_usd" numeric(12, 2) NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"available_at" timestamp with time zone NOT NULL,
	"payout_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "commissions_order_benef_uq" ON "commissions" USING btree ("order_id","beneficiary_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "commissions_benef_idx" ON "commissions" USING btree ("beneficiary_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "payouts" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"amount_usd" numeric(12, 2) NOT NULL,
	"network" text NOT NULL,
	"address" text NOT NULL,
	"txid" text,
	"status" text DEFAULT 'requested' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"paid_at" timestamp with time zone
);
