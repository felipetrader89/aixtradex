CREATE TABLE IF NOT EXISTS "affiliate_clicks" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"visitor_id" text,
	"path" text,
	"referrer" text,
	"country" text,
	"device" text,
	"utm_source" text,
	"utm_campaign" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "affiliate_clicks_code_idx" ON "affiliate_clicks" USING btree ("code","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "affiliate_clicks_at_idx" ON "affiliate_clicks" USING btree ("created_at");
--> statement-breakpoint
ALTER TABLE "site_visitors" ADD COLUMN IF NOT EXISTS "ref_code" text;
--> statement-breakpoint
ALTER TABLE "site_visitors" ADD COLUMN IF NOT EXISTS "utm_source" text;
--> statement-breakpoint
ALTER TABLE "site_visitors" ADD COLUMN IF NOT EXISTS "utm_campaign" text;
